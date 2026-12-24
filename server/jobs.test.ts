import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ItemTags } from '../shared/types.ts'
import { UserFacingError } from './contracts.ts'
import type { FoundItem, PreparedLayer, Stylist, TryOn } from './contracts.ts'
import { addItem, addPhoto, bodyPhoto, deleteItem, editItem, items } from './closet.ts'
import { createWorker, waitSeconds } from './jobs.ts'
import { Store } from './store.ts'

const data = Buffer.from('stub')
const tags: ItemTags = { name: 'Jeans', category: 'bottom', colours: ['blue'], pattern: 'plain', formality: 2, warmth: 3 }
const found: FoundItem = { tags, studio: true, turn: 0, box: [0, 0, 1000, 1000] }
let dir: string
let store: Store
let stylist: Stylist
let tryOn: TryOn
let worker: ReturnType<typeof createWorker>
const item = () => items(store, 'a')[0]!
const photo = () => bodyPhoto(store, 'a')!
const files = () => readdirSync(store.files).sort()

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'swish-worker-'))
  store = new Store(dir)
  store.db.exec("INSERT INTO visitors(id) VALUES ('a'), ('b')")
  stylist = {
    async readItems() { return [found] },
    async suggest() { return [] },
    async opinion() { return '' },
    async judge() { return { buy: false, reason: '', outfits: [], similarIds: [] } },
  }
  tryOn = {
    async prepareBase(input) {
      return { base: data, reference: input, meta: {}, defaults: { top: data, bottom: data, shoes: data } }
    },
    async prepareLayer({ reference }) { return { layer: reference } },
    async cutOut() { return data },
    async iron() { return data },
  }
  worker = createWorker({ store, stylist, tryOn }, 5)
})

afterEach(async () => {
  await worker.stop()
  vi.restoreAllMocks()
  store.close()
  rmSync(dir, { recursive: true, force: true })
})

async function batch() {
  worker.start()
  await worker.stop()
}

test('a restarted process recovers working jobs from disk, including the dependent layer', async () => {
  addItem(store, 'a', data, 'closet')
  addPhoto(store, 'a', data)
  store.db.prepare("UPDATE jobs SET status='working' WHERE visitor=?").run('a')
  store.close()
  store = new Store(dir)
  worker = createWorker({ store, stylist, tryOn })
  await batch()
  expect(item().reading).toBe('ready')
  expect(item().layer.status).toBe('waiting')
  await batch()
  expect(item().layer.status).toBe('ready')
})

test('a slow layer for an old photo cannot overwrite a new preview or create an orphan', async () => {
  addPhoto(store, 'a', data)
  addItem(store, 'a', data, 'closet')
  await batch()
  const original = photo().baseUrl!
  const slow = Promise.withResolvers<PreparedLayer>()
  const prepare = tryOn.prepareLayer
  tryOn.prepareLayer = () => slow.promise
  worker.start()
  try {
    expect(item().layer.status).toBe('working')
    tryOn.prepareLayer = prepare
    const next = Buffer.from('replacement')
    addPhoto(store, 'a', next)
    expect(photo()).toMatchObject({ baseUrl: original, status: 'waiting' })
    await expect.poll(() => item().layer.status, { timeout: 3000 }).toBe('ready')
    expect(photo().baseUrl).not.toBe(original)
    expect(files()).not.toContain(basename(original))
    const ready = files()
    const name = basename(item().layer.url!)
    slow.resolve({ layer: data, clip: data })
    await worker.stop()
    expect(files()).toEqual(ready)
    expect(basename(item().layer.url!)).toBe(name)
    expect(store.read(name).equals(next)).toBe(true)
  } finally {
    slow.resolve({ layer: data })
  }
})

test('failed replacement keeps the old preview and reports a correctable problem once', async () => {
  addPhoto(store, 'a', data)
  addItem(store, 'a', data, 'closet')
  await batch()
  await batch()
  const old = photo()
  const layer = item().layer
  const before = files()
  tryOn.prepareBase = vi.fn(async () => { throw new UserFacingError('Show your whole body.') })
  addPhoto(store, 'a', data)
  await batch()
  expect(photo()).toMatchObject({ baseUrl: old.baseUrl, defaults: old.defaults, status: 'failed', problem: 'Show your whole body.' })
  expect(item().layer).toEqual(layer)
  expect(files()).toEqual(before)
  expect(tryOn.prepareBase).toHaveBeenCalledTimes(1)
})

test('category changes during generation discard the old result and queue the new category', async () => {
  tryOn.cutOut = async () => undefined
  addItem(store, 'a', data, 'closet')
  addPhoto(store, 'a', data)
  await batch()
  const slow = Promise.withResolvers<PreparedLayer>()
  tryOn.prepareLayer = () => slow.promise
  worker.start()
  const changed = editItem(store, 'a', item(), { category: 'jacket' })
  slow.resolve({ layer: data })
  await worker.stop()
  expect(changed.layer.status).toBe('waiting')
  expect(item().layer).toEqual({ status: 'waiting' })
  const before = files()
  tryOn.prepareLayer = vi.fn(async () => ({ layer: data, clip: data }))
  await batch()
  expect(tryOn.prepareLayer).toHaveBeenCalledWith(expect.objectContaining({ item: { name: 'Jeans', category: 'jacket' } }))
  expect(item().layer.clipUrl).toBeTruthy()
  editItem(store, 'a', item(), { category: 'bag' })
  expect(files()).toEqual(before)
  expect(item().layer.status).toBe('none')
})

test('temporary errors get two delayed retries and unreadable items never generate layers', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  addPhoto(store, 'a', data)
  addItem(store, 'a', data, 'closet')
  stylist.readItems = vi.fn(async () => { throw new Error('internal error') })
  worker.start()
  await expect.poll(() => item().reading, { timeout: 3000 }).toBe('failed')
  expect(stylist.readItems).toHaveBeenCalledTimes(3)
  expect(log.mock.calls.map(([line]) => JSON.parse(line))).toEqual(
    [1, 2, 3].map(attempt => ({ job: 'read', attempt, message: 'internal error' })),
  )
  expect(item().layer.status).toBe('none')
  expect(JSON.stringify(item())).not.toContain('internal error')
})

test('job logs redact sensitive details echoed by providers', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  addItem(store, 'a', data, 'closet')
  stylist.readItems = async () => { throw new Error('Failed: data:image/jpeg;base64,example') }
  await batch()
  expect(log).toHaveBeenCalledTimes(1)
  expect(log.mock.calls[0]![0]).not.toContain('data:image')
})

test('one base, two jobs per visitor and three total even with a long first queue', async () => {
  for (const visitor of ['a', 'b']) {
    addPhoto(store, visitor, data)
    for (let i = 0; i < 4; i++) addItem(store, visitor, data, 'closet')
  }
  worker.start()
  expect(photo().status).toBe('working')
  expect(bodyPhoto(store, 'b')?.status).toBe('waiting')
  for (const visitor of ['a', 'b']) {
    expect(items(store, visitor).filter(i => i.reading === 'working')).toHaveLength(1)
  }
})

test('active reservations block a concurrent call, and actual spend persists', async () => {
  addItem(store, 'a', data, 'closet')
  addItem(store, 'b', data, 'closet')
  store.budget.onSpend('base', 9.998)
  const slow = Promise.withResolvers<FoundItem[]>()
  stylist.readItems = () => slow.promise
  worker.start()
  const other = items(store, 'b')[0]!.reading
  slow.resolve([found])
  await worker.stop()
  expect(other).toBe('waiting')
  expect(store.budget.available('b')).toBe(true)
  stylist.readItems = async () => {
    store.budget.onSpend('read', 0.002)
    return [found]
  }
  await batch()
  expect(store.budget.available('a')).toBe(false)
})

test('100 image jobs a day applies per visitor, and reading items carries on', async () => {
  for (let i = 0; i < 100; i++) await store.budget.run('a', 'layer', async () => {})
  addItem(store, 'a', data, 'closet')
  addPhoto(store, 'a', data)
  addPhoto(store, 'b', data)
  await batch()
  expect(item().reading).toBe('ready')
  expect(photo().status).toBe('waiting')
  expect(bodyPhoto(store, 'b')!.status).toBe('ready')
})

test('a queued layer pauses with too little left to pay for it, even if reads are still possible', async () => {
  addItem(store, 'a', data, 'closet')
  addPhoto(store, 'a', data)
  await batch()
  store.budget.onSpend('base', 9.99)
  await batch()
  expect(item().layer.status).toBe('waiting')
  expect(store.budget.available('a')).toBe(false)
  expect(store.budget.available('b')).toBe(true)
})

test('an older base that finishes after another upload is discarded', async () => {
  const first = addPhoto(store, 'a', data)
  worker.start()
  const replacement = addPhoto(store, 'a', data)
  await worker.stop()
  expect(photo().id).not.toBe(first.id)
  expect(photo()).toEqual(replacement)
  expect(files()).toHaveLength(1)
  await batch()
  expect(photo()).toMatchObject({ id: replacement.id, status: 'ready' })
  expect(files()).toHaveLength(5)
})

test('a screenshot becomes one item per picture, home photos are ironed, and deleting leaves no files', async () => {
  const wide = await sharp({ create: { width: 200, height: 100, channels: 3, background: 'red' } }).jpeg().toBuffer()
  const bag = { ...tags, name: 'Bag', category: 'bag' as const }
  stylist.readItems = async () => [
    { ...found, studio: false, turn: 90, box: [0, 0, 500, 1000] }, { ...found, tags: bag, box: [500, 0, 900, 500] },
  ]
  tryOn.cutOut = vi.fn(async photo => photo)
  tryOn.iron = vi.fn(async () => Buffer.from('ironed'))
  addItem(store, 'a', wide, 'closet')
  await batch()
  expect(items(store, 'a').map(i => [i.name, i.reading, i.tidying]).toSorted()).toEqual([['Bag', 'ready', true], ['Jeans', 'ready', true]])
  for (let i = 0; i < 3; i++) await batch()
  const [jeans] = items(store, 'a').filter(i => i.category === 'bottom')
  expect(items(store, 'a').some(i => i.tidying)).toBe(false)
  expect(store.read(basename(jeans!.photoUrl)).toString()).toBe('ironed')
  expect(tryOn.iron).toHaveBeenCalledTimes(1)
  const sizes = await Promise.all(vi.mocked(tryOn.cutOut).mock.calls.map(([photo]) => sharp(photo).metadata()))
  expect(sizes.map(m => [m.width, m.height])).toEqual([[100, 100], [80, 50]])
  expect(files()).toHaveLength(4)
  store.transaction(() => { for (const { id } of items(store, 'a')) deleteItem(store, 'a', id) })
  expect(files()).toEqual([])
})

test('a photo checked in a shop is only ironed once the item joins the closet', async () => {
  stylist.readItems = async () => [{ ...found, studio: false }]
  tryOn.iron = vi.fn(async () => Buffer.from('ironed'))
  addItem(store, 'a', data, 'checking')
  for (let i = 0; i < 4; i++) await batch()
  expect(tryOn.iron).not.toHaveBeenCalled()
  const [item] = items(store, 'a')
  expect(item!.tidying).toBeUndefined()
  editItem(store, 'a', item!, { list: 'closet' })
  for (let i = 0; i < 4; i++) await batch()
  expect(tryOn.iron).toHaveBeenCalledTimes(1)
  expect(store.read(basename(items(store, 'a')[0]!.photoUrl)).toString()).toBe('ironed')
})

test('a failed cut-out keeps the photo and never blocks the item', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  tryOn.cutOut = async () => { throw new UserFacingError('No') }
  const { photoUrl } = addItem(store, 'a', data, 'closet')
  await batch()
  await batch()
  expect(item()).toMatchObject({ photoUrl, reading: 'ready' })
  expect(item().problem).toBeUndefined()
  expect(item().tidying).toBeUndefined()
})

test('an older database gains cut-outs, and a second reading that fails keeps what is known', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  addItem(store, 'a', data, 'closet')
  await batch()
  store.db.exec("DELETE FROM jobs WHERE kind='cut'; ALTER TABLE items DROP COLUMN clean; PRAGMA user_version=1")
  store.close()
  store = new Store(dir)
  worker = createWorker({ store, stylist, tryOn })
  expect(item().reading).toBe('waiting')
  stylist.readItems = vi.fn(async () => { throw new UserFacingError('Not clear.') })
  await batch()
  expect(stylist.readItems).toHaveBeenCalledWith(data, false)
  expect(item()).toMatchObject({ reading: 'ready', name: 'Jeans' })
})

test('the wait covers the photo and every item that still needs a preview, then ends', async () => {
  expect(waitSeconds(store, 'a')).toBe(0)
  addItem(store, 'a', data, 'closet')
  const alone = waitSeconds(store, 'a')
  addPhoto(store, 'a', data)
  expect(waitSeconds(store, 'a')).toBeGreaterThan(alone + 20)
  for (let i = 0; i < 3; i++) await batch()
  expect(waitSeconds(store, 'a')).toBe(0)
})
