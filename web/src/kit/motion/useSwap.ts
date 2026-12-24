import { useLayoutEffect, useRef } from 'react'
import type { outfitLayers } from '../layers.ts'
import { easeSettle, easeSweep, ms, reduced } from './motion.ts'

type Outfit = ReturnType<typeof outfitLayers>

export function useSwap(shown?: Outfit) {
  const stage = useRef<HTMLDivElement>(null)
  const previous = useRef<Outfit | undefined>(undefined)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = shown
    const node = stage.current!
    if (!before || !shown || reduced() || node.closest('[data-wiping]')) return
    const old = new Set([...before.layers.map(layer => layer.url), ...before.tiles.map(tile => tile.photoUrl)])
    const added = [...node.querySelectorAll('img')].filter(img => !old.has(img.getAttribute('src')!))
    if (!added.length) return
    const drops = added.map(img => img.animate(
      [{ transform: 'translateY(-20px)' }, { transform: 'none' }],
      { duration: ms.change, easing: easeSettle },
    ))
    const flick = node.querySelector('.sw-flick')!.animate([
      { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
      { clipPath: 'inset(0)', opacity: 1 },
      { clipPath: 'inset(0 0 0 100%)', opacity: 0 },
    ], { duration: ms.screen, easing: easeSweep })
    return () => {
      drops.forEach(drop => drop.cancel())
      flick.cancel()
    }
  }, [shown])

  return stage
}
