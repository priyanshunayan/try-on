import { useLayoutEffect, useRef } from 'react'
import { BrushStroke } from './BrushStroke.tsx'
import { easeOut, ms, reduced } from './motion.ts'

export function TabMarker({ active }: { active: boolean }) {
  return <span aria-hidden="true" className="sw-marker" data-active={active}>
    <BrushStroke mode={active ? 'paint' : 'still'} />
  </span>
}

export function useTabSlide(path: string, tab: number) {
  const screen = useRef<HTMLDivElement>(null)
  const previous = useRef(tab)
  const positions = useRef(new Map<string, number>())

  useLayoutEffect(() => {
    const element = screen.current
    if (!element) return
    const direction = Math.sign(tab - previous.current)
    previous.current = tab
    const slide = direction && !reduced() ? element.animate(
      [{ transform: `translateX(${direction * 22}px)` }, { transform: 'none' }],
      { duration: ms.screen, easing: easeOut },
    ) : undefined

    // The saved offset may be below the fold until the closet has loaded.
    const y = positions.current.get(path) ?? 0
    const resize = new ResizeObserver(restore)
    function restore() {
      window.scrollTo({ top: y, behavior: 'instant' })
      if (window.scrollY >= y - 1) resize.disconnect()
    }
    resize.observe(element)
    restore()
    function remember() {
      positions.current.set(path, window.scrollY)
    }
    const stop = () => resize.disconnect()
    window.addEventListener('scroll', remember)
    window.addEventListener('pointerdown', stop)
    window.addEventListener('wheel', stop)
    window.addEventListener('keydown', stop)
    return () => {
      slide?.cancel()
      resize.disconnect()
      window.removeEventListener('scroll', remember)
      window.removeEventListener('pointerdown', stop)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('keydown', stop)
    }
  }, [path, tab])
  return screen
}
