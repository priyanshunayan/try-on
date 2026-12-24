import { useLayoutEffect, useRef, useState } from 'react'
import type { Item } from '../../../shared/types.ts'
import type { outfitLayers } from './layers.ts'

type Outfit = ReturnType<typeof outfitLayers>
const limit = 24

function decode(url: string) {
  const image = new Image()
  image.src = url
  return { image, ready: image.decode().then(() => true, () => false) }
}

function sources(outfit: Outfit) {
  const urls = [
    ...outfit.layers.flatMap(layer => layer.clipUrl ? [layer.url, layer.clipUrl] : [layer.url]),
    ...outfit.tiles.map(item => item.photoUrl),
  ]
  return [...new Set(urls)].slice(0, limit)
}

export function layerBudget(next: Outfit, items: readonly Item[], preload: readonly string[], recent: string[]) {
  const keep = new Set(sources(next))
  const choices = new Map(preload.length ? items.map(item => [item.id, item] as const) : [])
  for (const id of preload) {
    if (keep.size >= limit) break
    const item = choices.get(id)
    if (!item) continue
    const { layer } = item
    if (next.layers.length && item.category !== 'bag' && layer.status === 'ready' && layer.url) {
      keep.add(layer.url)
      if (layer.clipUrl && keep.size < limit) keep.add(layer.clipUrl)
    } else keep.add(item.photoUrl)
  }
  for (const url of recent) {
    if (keep.size >= limit) break
    keep.add(url)
  }
  return keep
}

const none: string[] = []

export function useDecoded(next: Outfit, items: readonly Item[], preload: readonly string[] = none) {
  const cache = useRef(new Map<string, ReturnType<typeof decode>>())
  const recent = useRef<string[]>([])
  const [shown, setShown] = useState<Outfit>()
  const [failed, setFailed] = useState<string[]>([])
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    const images = cache.current
    return () => {
      for (const { image } of images.values()) if (!image.complete) image.removeAttribute('src')
      images.clear()
    }
  }, [])

  useLayoutEffect(() => {
    let current = true
    const images = cache.current
    const wanted = sources(next)
    const keep = layerBudget(next, items, preload, recent.current)
    for (const [url, entry] of images) {
      if (keep.has(url)) continue
      if (!entry.image.complete) entry.image.removeAttribute('src')
      images.delete(url)
    }
    for (const url of keep) if (!images.has(url)) images.set(url, decode(url))
    void Promise.all(wanted.map(url => images.get(url)?.ready)).then(results => {
      if (!current) return
      const broken = wanted.filter((_, index) => !results[index])
      setFailed(broken)
      if (!broken.length) {
        recent.current = [...new Set([...wanted, ...recent.current.filter(url => keep.has(url))])]
        setShown(next)
      }
    })
    return () => { current = false }
  }, [next, items, preload, attempt])

  function retry() {
    for (const url of failed) cache.current.delete(url)
    setFailed([])
    setAttempt(n => n + 1)
  }
  return { shown, failed, retry }
}
