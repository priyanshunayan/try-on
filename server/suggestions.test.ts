import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Pictures, SuggestInput } from './contracts.ts'
import { buildApp } from './app.ts'
import { addItem } from './closet.ts'
import { createFakeStylist, createFakeTryOn } from './fakes.ts'
import { createWorker } from './jobs.ts'
import { Store } from './store.ts'

let dir: string
let store: Store
let app: ReturnType<typeof buildApp>
let cookie: string
let visitor: string
let id: string
const suggest = vi.fn(async (input: SuggestInput, see?: () => Promise<Pictures>) => {
  if (see) store.budget.onSpend('style', 0.002)
  return [{ itemIds: [input.items[0]!.id], occasion: input.occasion, reason: 'These colours go well together.' }]
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-24T19:00:00Z'))
  dir = mkdtempSync(join(tmpdir(), 'swish-suggestions-'))
  store = new Store(dir)
  suggest.mockClear()
  const stylist = createFakeStylist()
  stylist.suggest = suggest
  stylist.readItems = async () => [{
    tags: { name: 'Dress', category: 'dress', colours: ['blue'], pattern: 'plain', formality: 2, warmth: 2 },
    studio: true, turn: 0, box: [0, 0, 1000, 1000],
  }]
  const services = { store, stylist, tryOn: createFakeTryOn() }
  app = buildApp(services)
  const session = await app.inject({ method: 'POST', url: '/api/session' })
  cookie = 'swish=' + session.cookies[0]!.value
  visitor = store.db.prepare('SELECT id FROM visitors').get()!.id as string
  id = addItem(store, visitor, Buffer.from('stub'), 'closet').id
  const worker = createWorker(services)
  worker.start()
  await worker.stop()
})

afterEach(async () => {
  await app.close()
  store.close()
  rmSync(dir, { recursive: true, force: true })
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function get(query = '') {
  const res = await app.inject({ url: '/api/suggestions' + query, headers: { cookie } })
  expect(res.statusCode).toBe(200)
  return res.json().outfits
}

test('reloads share a paid call and the cache varies by input and UTC day', async () => {
  const requests = await Promise.all([get(), get(), get()])
  expect(requests[0]).toEqual(await get())
  expect(suggest).toHaveBeenCalledTimes(1)
  await get('?occasion=work')
  await get('?count=2')
  await get('?item=' + id)
  expect(suggest).toHaveBeenCalledTimes(4)
  await app.inject({ method: 'PATCH', url: '/api/items/' + id, headers: { cookie }, payload: { name: 'Blue dress' } })
  await get()
  expect(suggest).toHaveBeenCalledTimes(5)
  expect(suggest.mock.lastCall![0].items[0]!.name).toBe('Blue dress')
  vi.setSystemTime(new Date('2026-12-25T00:00:00Z'))
  await get()
  expect(suggest).toHaveBeenCalledTimes(6)
})

test('only today and the preceding two UTC dates affect avoidance and caching', async () => {
  const wear = async (wornOn: string) => {
    const res = await app.inject({
      method: 'POST', url: '/api/outfits', headers: { cookie },
      payload: { itemIds: [id], occasion: 'work', reason: 'A blue dress.', wornOn },
    })
    expect(res.statusCode).toBe(201)
    await get()
  }
  await get()
  await wear('2026-12-21')
  await wear('2026-12-25')
  expect(suggest).toHaveBeenCalledTimes(1)
  expect(suggest.mock.lastCall![0].avoid).toEqual([])
  await wear('2026-12-22')
  await wear('2026-12-24')
  expect(suggest).toHaveBeenCalledTimes(2)
  expect(suggest.mock.lastCall![0].avoid).toEqual([[id]])
})

test('styling spends money without consuming the visitor job quota and rules-only results are never cached', async () => {
  for (let i = 0; i < 99; i++) await store.budget.run(visitor, 'layer', async () => {})
  await get()
  expect(store.budget.available(visitor, 'layer')).toBe(true)
  await store.budget.run(visitor, 'layer', async () => {})
  expect(store.budget.available(visitor, 'layer')).toBe(false)
  store.budget.onSpend('base', 9.983)
  await get('?occasion=work')
  expect(suggest.mock.lastCall![1]).toBeDefined()
  expect(store.budget.available(visitor, 'style')).toBe(false)
  for (let i = 0; i < 2; i++) {
    expect(await get('?occasion=evening')).toHaveLength(1)
    expect(suggest.mock.lastCall![1]).toBeUndefined()
  }
  expect(suggest).toHaveBeenCalledTimes(4)
})

test('when the AI fails the rules answer, and the next visit asks again', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  suggest.mockRejectedValueOnce(new Error('Stylist unavailable'))
  expect(await get()).toHaveLength(1)
  expect(suggest.mock.calls.map(([, see]) => !!see)).toEqual([true, false])
  expect(log).toHaveBeenCalledTimes(1)
  await get()
  expect(suggest.mock.lastCall![1]).toBeDefined()
})

test('one visitor can ask the stylist 100 times a day', async () => {
  for (let i = 0; i < 99; i++) await store.budget.run(visitor, 'style', async () => {})
  expect(store.budget.available(visitor, 'style')).toBe(true)
  await store.budget.run(visitor, 'style', async () => {})
  expect(store.budget.available(visitor, 'style')).toBe(false)
  expect(store.budget.available('someone else', 'style')).toBe(true)
})

test('gives an opinion only on items the visitor owns', async () => {
  const opinion = (payload: object) => app.inject({ method: 'POST', url: '/api/opinion', headers: { cookie }, payload })
  expect((await opinion({ itemIds: [id], occasion: 'work' })).json()).toEqual({ reason: 'These colours go well together.' })
  expect((await opinion({ itemIds: ['other'], occasion: 'work' })).statusCode).toBe(404)
  expect((await opinion({ itemIds: [id, id], occasion: 'work' })).statusCode).toBe(404)
  expect((await opinion({ itemIds: [], occasion: 'work' })).statusCode).toBe(400)
  expect((await opinion({ itemIds: [id], occasion: 'party' })).statusCode).toBe(400)
})
