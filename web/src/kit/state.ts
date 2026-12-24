import { useSyncExternalStore } from 'react'
import type { State, WorkStatus } from '../../../shared/types.ts'
import { ApiProblem, getState } from './api.ts'

type Change = (current: State) => State
type Snapshot = { state: State | null; loading: boolean; problem: string | null }

let snapshot: Snapshot = { state: null, loading: true, problem: null }
let confirmed: State | null = null
let version = 0
let reading = false
let timer: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()
const pending: Change[] = []
let writes = Promise.resolve()

function busy(status: WorkStatus | undefined) {
  return status === 'waiting' || status === 'working'
}

function schedule() {
  const { state } = snapshot
  const poll = listeners.size && !document.hidden && state && (
    busy(state.photo?.status) || state.items.some(item => item.tidying || busy(item.reading) || busy(item.layer.status))
  )
  if (!poll) {
    clearInterval(timer)
    timer = undefined
  } else {
    timer ??= setInterval(() => {
      if (!reading) void refresh()
    }, 2000)
  }
}

function publish(problem: string | null = null, loading = false) {
  const state = confirmed && pending.reduce((current, change) => change(current), confirmed)
  snapshot = { state, loading, problem }
  schedule()
  listeners.forEach(listener => listener())
}

function message(error: unknown) {
  return error instanceof ApiProblem ? error.message : 'Something went wrong. Try again.'
}

export function refresh() {
  return reconcile(null)
}

async function reconcile(problem: string | null) {
  const ticket = ++version
  reading = true
  if (!confirmed && !snapshot.loading) publish(null, true)
  try {
    const next = await getState()
    if (ticket !== version || pending.length) return
    confirmed = next
    publish(problem)
  } catch (error) {
    if (ticket === version && !pending.length) publish(message(error))
  } finally {
    if (ticket === version) reading = false
  }
}

// Show all edits immediately, but send them in order. Replay later edits on
// the confirmed state so one rollback never undoes another edit.
function update<T>(change: Change, request: () => Promise<T>): Promise<T> {
  if (!confirmed) return Promise.reject(new ApiProblem('Wait for your closet to load.'))
  pending.push(change)
  publish()
  const result = writes.then(request)
  writes = result.then(
    () => {
      confirmed = change(confirmed!)
      pending.shift()
      publish()
      if (!pending.length) void refresh()
    },
    error => {
      pending.shift()
      const problem = message(error)
      publish(problem)
      if (!pending.length) void reconcile(problem)
    },
  )
  return result
}

function onVisible() {
  schedule()
  if (!document.hidden) void refresh()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    schedule()
    void refresh()
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      schedule()
    }
  }
}

const getSnapshot = () => snapshot
export const store = { getSnapshot, subscribe, refresh, update }

export function useSwish() {
  return { ...useSyncExternalStore(subscribe, getSnapshot), refresh, update }
}
