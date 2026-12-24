import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { State } from '../../../shared/types.ts'
import { ApiProblem, getState } from './api.ts'

vi.mock('./api.ts', async importOriginal => ({
  ...await importOriginal<typeof import('./api.ts')>(),
  getState: vi.fn(),
}))

const read = vi.mocked(getState)
const ready: State = { photo: null, items: [], outfits: [], aiAvailable: true, waitSeconds: 0 }
const working: State = { ...ready, photo: { id: '1', status: 'working' } }
let store: typeof import('./state.ts').store

beforeEach(async () => {
  vi.resetModules()
  read.mockReset().mockResolvedValue(ready)
  store = (await import('./state.ts')).store
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('ignores older responses and errors after a newer refresh', async () => {
  const slow = Promise.withResolvers<State>()
  const older = Promise.withResolvers<State>()
  read.mockReturnValueOnce(slow.promise).mockReturnValueOnce(older.promise)
  const first = store.refresh()
  const second = store.refresh()
  await store.refresh()
  older.resolve(working)
  slow.reject(new Error())
  await Promise.all([first, second])
  expect(store.getSnapshot()).toEqual({ state: ready, loading: false, problem: null })
})

it('rolls back a failed request and discards a poll that began before it', async () => {
  await store.refresh()
  const poll = Promise.withResolvers<State>()
  read.mockReturnValueOnce(poll.promise)
  const pending = store.refresh()
  const save = Promise.withResolvers<void>()
  const edit = store.update(() => working, () => save.promise)
  expect(store.getSnapshot().state).toEqual(working)
  save.reject(new ApiProblem('Try again.'))
  await expect(edit).rejects.toThrow('Try again.')
  poll.resolve(working)
  await pending
  expect(store.getSnapshot()).toEqual({ state: ready, loading: false, problem: 'Try again.' })
})

it('a poll from before a successful write cannot replace the reconciled state', async () => {
  await store.refresh()
  const slow = Promise.withResolvers<State>()
  read.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(working)
  const poll = store.refresh()
  await store.update(s => ({ ...s, aiAvailable: false }), async () => {})
  slow.resolve(ready)
  await poll
  expect(store.getSnapshot().state).toEqual(working)
})

it('keeps later optimistic edits when the first fails and reconciles after success', async () => {
  await store.refresh()
  const save = Promise.withResolvers<void>()
  const first = store.update(s => ({ ...s, photo: working.photo }), () => save.promise)
  const second = store.update(s => ({ ...s, aiAvailable: false }), async () => 'saved')
  await store.refresh()
  expect(store.getSnapshot().state).toEqual({ ...working, aiAvailable: false })
  const sync = Promise.withResolvers<State>()
  read.mockReturnValueOnce(sync.promise)
  save.reject(new Error())
  await expect(first).rejects.toThrow()
  await expect(second).resolves.toBe('saved')
  expect(store.getSnapshot().state).toEqual({ ...ready, aiAvailable: false })
  sync.resolve(ready)
  await sync.promise
  expect(store.getSnapshot().state).toEqual(ready)
})

it('shares polling, stops when hidden or idle, and refreshes on focus', async () => {
  vi.useFakeTimers()
  const doc = Object.assign(new EventTarget(), { hidden: false })
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', new EventTarget())
  read.mockResolvedValue(working)
  const off = store.subscribe(() => {})
  const off2 = store.subscribe(() => {})
  await vi.advanceTimersByTimeAsync(3999)
  expect(read).toHaveBeenCalledTimes(2)
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(4000)
  expect(read).toHaveBeenCalledTimes(2)
  doc.hidden = false
  read.mockResolvedValue(ready)
  doc.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(4000)
  expect(read).toHaveBeenCalledTimes(3)
  off()
  window.dispatchEvent(new Event('focus'))
  expect(read).toHaveBeenCalledTimes(4)
  off2()
  window.dispatchEvent(new Event('focus'))
  expect(read).toHaveBeenCalledTimes(4)
})

it('refreshes even when a write succeeded on the server but the response was lost', async () => {
  await store.refresh()
  read.mockResolvedValueOnce(working)
  await expect(store.update(s => ({ ...s, aiAvailable: false }), async () => {
    throw new ApiProblem('Try again.')
  })).rejects.toThrow()
  expect(store.getSnapshot()).toEqual({ state: working, loading: false, problem: 'Try again.' })
})
