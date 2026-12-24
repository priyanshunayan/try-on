import { afterEach, expect, it, vi } from 'vitest'
import { api, type Item, type Suggestion } from '../../kit/index.ts'
import { closetKey, localDate, ranked, readToday, remember, switchBase } from './outfit.ts'
import { askStylist, atIndex, swap, withSuggestions } from './useOutfits.ts'

function item(category: Item['category'], changes: Partial<Item> = {}): Item {
  return {
    id: category, category, name: category, list: 'closet', inWash: false, colours: ['red'],
    pattern: 'plain', formality: 2, warmth: 2, photoUrl: '', reading: 'ready',
    layer: { status: 'none' }, createdAt: 1, ...changes,
  }
}

const top = item('top')
const bottom = item('bottom')
const dress = item('dress')
const bag = item('bag')
const date = '2026-01-02'
const outfit: Suggestion = { itemIds: ['top', 'bottom'], occasion: 'work', reason: '' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('reuses the suggestion after a swap, even when the items are in a different order', () => {
  const suggested = { ...outfit, reason: 'Wear the shirt open.' }
  expect(swap([bottom, top], 'work', 2, [suggested])).toEqual(atIndex([suggested], 0))
})

it('keeps a reason for saving and asks only after the last swap settles', async () => {
  vi.useFakeTimers()
  const request = vi.spyOn(api, 'getOpinion').mockResolvedValue({ reason: 'Keep the bag.' })
  const done = vi.fn()
  const cancel = askStylist(outfit, done)
  await vi.advanceTimersByTimeAsync(500)
  cancel()
  const next = swap([top, bottom, bag], 'work', 1, [outfit])
  expect(next.opinionState).toBe('asking')
  expect(next.current?.reason).toBeTruthy()
  askStylist(next.current!, done)
  await vi.advanceTimersByTimeAsync(599)
  expect(request).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(request).toHaveBeenCalledExactlyOnceWith(['top', 'bottom', 'bag'], 'work')
  expect(done).toHaveBeenCalledExactlyOnceWith('Keep the bag.')
})

it('ignores a late answer after leaving an outfit and falls back if the next request fails', async () => {
  vi.useFakeTimers()
  const late = Promise.withResolvers<{ reason: string }>()
  vi.spyOn(api, 'getOpinion').mockReturnValueOnce(late.promise).mockRejectedValueOnce(new Error())
  const done = vi.fn()
  const cancel = askStylist(outfit, done)
  await vi.advanceTimersByTimeAsync(600)
  cancel()
  const next = swap([dress, bag], 'evening', 0).current!
  askStylist(next, done)
  await vi.advanceTimersByTimeAsync(600)
  late.resolve({ reason: 'Too late.' })
  await vi.runAllTimersAsync()
  expect(done).toHaveBeenCalledExactlyOnceWith(next.reason)
})

it('uses the local calendar date near both ends of a day', () => {
  expect(localDate(new Date(2026, 0, 2, 0, 1))).toBe(date)
  expect(localDate(new Date(2026, 0, 2, 23, 59))).toBe(date)
})

it('round trips a changed outfit and accepts a Closet selection only while it is wearable today', () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) })
  remember(outfit, date)
  expect(JSON.parse(storage.get('swish-today')!)).toEqual({ date, ...outfit })
  expect(readToday([top, bottom], date)).toEqual(outfit)
  expect(readToday([top, bottom], '2026-01-03')).toBeUndefined()
  expect(readToday([top], date)).toBeUndefined()
  for (const change of [{ list: 'checking' }, { list: 'wishlist' }, { inWash: true }, { category: 'dress' }] as const) {
    expect(readToday([top, { ...bottom, ...change }], date)).toBeUndefined()
  }
  storage.set('swish-today', '{')
  expect(readToday([top, bottom], date)).toBeUndefined()
})

it('keeps edits when suggestions arrive and resumes at the matching set regardless of order', () => {
  const first = { ...outfit, itemIds: ['dress'] }
  const batch = [first, { ...outfit, itemIds: ['bottom', 'top'], reason: 'An old sentence.' }]
  expect(withSuggestions(undefined, batch).current).toBe(first)
  expect(withSuggestions(outfit, batch)).toEqual({ index: 1, current: outfit })
  const custom = withSuggestions({ ...outfit, itemIds: ['top', 'bottom', 'bag'] }, batch)
  expect(atIndex(batch, custom.index + 1)).toEqual({ current: first, index: 0, wrapped: false })
})

it('wraps only after the last outfit in the returned batch', () => {
  for (const length of [1, 3, 8]) {
    const batch = Array.from({ length }, (_, i) => ({ ...outfit, itemIds: [String(i)] }))
    for (let i = 0; i < length; i++) expect(atIndex(batch, i)).toEqual({ index: i, current: batch[i], wrapped: false })
    expect(atIndex(batch, length)).toEqual({ index: 0, current: batch[0], wrapped: true })
  }
})

it('ignores layer updates but refreshes suggestions for changed clothes', () => {
  const before = closetKey([top])
  expect(closetKey([{ ...top, layer: { status: 'ready', url: 'new' } }])).toBe(before)
  expect(closetKey([{ ...top, name: 'Red shirt' }])).not.toBe(before)
  expect(closetKey([top, dress])).not.toBe(before)
})

it('prefers matching colour, warmth and formality without scoring the item being replaced', () => {
  const other = item('top', { colours: ['green'], id: 'other' })
  const warm = item('top', { warmth: 5, id: 'warm' })
  const formal = item('top', { formality: 4, id: 'formal' })
  const items = [bottom, other, warm, formal, top]
  expect(ranked(items, [other, bottom], 'top', 'everyday')[0]).toBe(top)
  expect(ranked(items, [], 'top', 'work')[0]).toBe(formal)
  expect(items[0]).toBe(bottom)
})

it('switches both halves together, keeps extras and needs both a top and bottom', () => {
  const items = [top, bottom, bag, dress]
  expect(switchBase(items, [dress, bag], 'work')).toEqual([top, bottom, bag])
  expect(switchBase(items, [top, bottom, bag], 'work')).toEqual([dress, bag])
  expect(switchBase([top, dress], [dress], 'work')).toBeUndefined()
})
