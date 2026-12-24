import { useLayoutEffect, useRef, useState } from 'react'
import type { BodyPhoto, Item } from '../../../shared/types.ts'
import type { outfitLayers } from './layers.ts'

type Outfit = ReturnType<typeof outfitLayers>

function decode(url: string) {
  const image = new Image()
  image.src = url
  return image.decode().then(() => image, () => null)
}

function sources(outfit: Outfit) {
  return [
    ...outfit.layers.flatMap(layer => layer.clipUrl ? [layer.url, layer.clipUrl] : [layer.url]),
    ...outfit.tiles.map(item => item.photoUrl),
  ]
}

export function useDecoded(next: Outfit, photo: BodyPhoto | null, items: readonly Item[]) {
  const cache = useRef(new Map<string, Promise<HTMLImageElement | null>>())
  const [shown, setShown] = useState<Outfit>()
  const [failed, setFailed] = useState<string[]>([])
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    let current = true
    const images = cache.current
    const wanted = sources(next)
    const keep = new Set(wanted)
    if (next.layers.length) {
      for (const url of Object.values(photo?.defaults ?? {})) keep.add(url)
      for (const { layer, category, photoUrl } of items) {
        if (category === 'bag') keep.add(photoUrl)
        if (layer.status !== 'ready') continue
        if (layer.url) keep.add(layer.url)
        if (layer.clipUrl) keep.add(layer.clipUrl)
      }
    }
    for (const url of images.keys()) if (!keep.has(url)) images.delete(url)
    // Keep decoded images alive, but never block a swap on unworn clothes.
    for (const url of keep) if (!images.has(url)) images.set(url, decode(url))
    void Promise.all(wanted.map(url => images.get(url))).then(results => {
      if (!current) return
      const broken = wanted.filter((_, index) => !results[index])
      setFailed(broken)
      if (!broken.length) setShown(next)
    })
    return () => { current = false }
  }, [next, photo, items, attempt])

  function retry() {
    for (const url of failed) cache.current.delete(url)
    setFailed([])
    setAttempt(n => n + 1)
  }
  return { shown, failed, retry }
}
