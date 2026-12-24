import { useLayoutEffect, useState } from 'react'
import { api, type Item } from '../../kit/index.ts'
import { errorMessage, markStarted } from './visit.tsx'

export type Local = { key: string; file: File; index: number; problem?: string }
type Saved = { key: string; item: Item; index?: number }
type Entry = Local | Saved

// One limit across selections and retries. Reading and refreshing don't occupy a slot.
export function uploadQueue() {
  const waiting: (() => Promise<void>)[] = []
  let active = 0
  function start() {
    if (active === 3) return
    const next = waiting.shift()
    if (!next) return
    active++
    void next().finally(() => {
      active--
      start()
    })
  }
  return {
    add(job: () => Promise<void>) {
      waiting.push(job)
      start()
    },
    clear() { waiting.length = 0 },
  }
}

export function useUploads(items: Item[], refresh: () => Promise<void>) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [queue] = useState(uploadQueue)
  useLayoutEffect(() => queue.clear, [queue])

  function replace(entry: Entry) {
    setEntries(rows => rows.map(row => row.key === entry.key ? entry : row))
  }

  function send({ key, file, index }: Local) {
    queue.add(async () => {
      try {
        const item = await api.addItem(file)
        markStarted()
        replace({ key, item, index })
        void refresh()
      } catch (error) {
        replace({ key, file, index, problem: errorMessage(error) })
      }
    })
  }

  function pick(files: File[]) {
    const added = files.map((file, index) => ({ key: URL.createObjectURL(file), file, index }))
    setEntries(rows => [...rows, ...added])
    added.forEach(send)
  }

  function retry(entry: Local) {
    replace({ ...entry, problem: undefined })
    send(entry)
  }

  function remove(key: string) {
    setEntries(rows => rows.filter(row => row.key !== key))
  }

  async function change(row: Saved, deleting: boolean) {
    if (deleting) {
      await api.deleteItem(row.item.id)
    } else {
      const item = await api.retryItem(row.item.id)
      // Keep a retried item in the returning visitor's batch after its error clears.
      setEntries(rows => rows.some(r => r.key === row.key) ? rows : [...rows, { key: row.key, item }])
    }
    await refresh()
    if (deleting) remove(row.key)
  }

  // Preserve picker order and tile identity even when requests finish out of order.
  const closet = new Map(items.filter(i => i.list === 'closet').map(i => [i.id, i]))
  const added: Entry[] = entries.map(row => {
    if ('file' in row) return row
    const item = closet.get(row.item.id) ?? row.item
    closet.delete(item.id)
    return { ...row, item }
  })
  const previous: Saved[] = Array.from(closet.values(), item => ({ key: item.id, item }))
  const sending = entries.some(row => 'file' in row && !row.problem)

  return { added, previous, pick, retry, remove, change, sending }
}

export function missingClothes(items: Item[]) {
  const ready = items.filter(i => i.list === 'closet' && !i.inWash && i.reading === 'ready')
  const categories = new Set(ready.map(i => i.category))
  if (categories.has('dress') || (categories.has('top') && categories.has('bottom'))) return ''
  if (categories.has('top')) return 'Add bottoms or a dress.'
  if (categories.has('bottom')) return 'Add a top or a dress.'
  return 'Add a top and bottom, or a dress.'
}
