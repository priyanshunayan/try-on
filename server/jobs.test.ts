import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ItemTags } from '../shared/types.ts'
import { UserFacingError } from './contracts.ts'
import type { PreparedLayer, Stylist, TryOn } from './contracts.ts'
import { addItem, addPhoto, bodyPhoto, editItem, items } from './closet.ts'
import { createWorker } from './jobs.ts'
import { Store } from './store.ts'

const data = Buffer.from('stub')
const tags: ItemTags = { name: 'Jeans', category: 'bottom', colours: ['blue'], pattern: 'plain', formality: 2, warmth: 3 }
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
    async readItem() { return tags },
    async suggest() { return [] },
    judge() { return { buy: false, outfits: [], similarIds: [] } },
  }
  tryOn = {
    async prepareBase(input) {
      return { base: data, reference: input, meta: {}, defaults: { top: data, bottom: data, shoes: data } }
    },
    async prepareLayer({ reference }) { return { layer: reference } },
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
  stylist.readItem = vi.fn(async () => { throw new Error('internal error') })
  worker.start()
  await expect.poll(() => item().reading, { timeout: 3000 }).toBe('failed')
  expect(stylist.readItem).toHaveBeenCalledTimes(3)
  expect(log.mock.calls.map(([line]) => JSON.parse(line))).toEqual(
    [1, 2, 3].map(attempt => ({ job: 'read', attempt, message: 'internal error' })),
  )
  expect(item().layer.status).toBe('none')
  expect(JSON.stringify(item())).not.toContain('internal error')
})

test('job logs redact sensitive details echoed by providers', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  addItem(store, 'a', data, 'closet')
  stylist.readItem = async () => { throw new Error('Failed: data:image/jpeg;base64,example') }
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
  const slow = Promise.withResolvers<ItemTags>()
  stylist.readItem = () => slow.promise
  worker.start()
  const other = items(store, 'b')[0]!.reading
  slow.resolve(tags)
  await worker.stop()
  expect(other).toBe('waiting')
  expect(store.budget.available('b')).toBe(true)
  stylist.readItem = async () => {
    store.budget.onSpend('read', 0.002)
    return tags
  }
  await batch()
  expect(store.budget.available('a')).toBe(false)
})

test('60 image jobs a day applies per visitor, and reading items carries on', async () => {
  for (let i = 0; i < 60; i++) await store.budget.run('a', 'layer', async () => {})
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
