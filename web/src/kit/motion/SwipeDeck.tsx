import { Children, useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { dragOffset, ms, reduced, settleTime, swipeIndex } from './motion.ts'
import './motion.css'

type Props = { children: ReactNode; index: number; onChange: (index: number) => void }
type Drag = {
  id: number; x: number; y: number; width: number; start: number
  lastX: number; time: number; speed: number; active: boolean
}

export function SwipeDeck({ children, index, onChange }: Props) {
  const slides = Children.toArray(children)
  const count = slides.length
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const [offset, setOffset] = useState(0)
  const [duration, setDuration] = useState<number>(ms.screen)

  useEffect(() => {
    function cancel() {
      drag.current = null
      setDuration(0)
      setOffset(0)
    }
    document.addEventListener('visibilitychange', cancel)
    return () => document.removeEventListener('visibilitychange', cancel)
  }, [])

  function go(to: number, time: number = ms.screen) {
    drag.current = null
    setOffset(0)
    setDuration(time)
    if (to !== index && to >= 0 && to < count) onChange(to)
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || count < 2) return
    suppressClick.current = false
    const slide = e.currentTarget.querySelector<HTMLElement>('.sw-current')
    if (!slide) return
    drag.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY, width: slide.offsetWidth,
      start: new DOMMatrix(getComputedStyle(slide).transform).m41,
      lastX: e.clientX, time: e.timeStamp, speed: 0, active: false,
    }
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (!d.active) {
      const dy = e.clientY - d.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return
      if (Math.abs(dx) < Math.abs(dy)) {
        drag.current = null
        return
      }
      e.currentTarget.setPointerCapture(d.id)
      d.active = suppressClick.current = true
    }
    const elapsed = e.timeStamp - d.time
    if (elapsed >= 8) {
      d.speed = (e.clientX - d.lastX) / elapsed
      d.lastX = e.clientX
      d.time = e.timeStamp
    }
    setDuration(0)
    setOffset(dragOffset(index, count, d.start + dx, d.width))
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.active) return
    const velocity = e.timeStamp - d.time > 80 ? 0 : d.speed
    const next = swipeIndex(index, count, e.clientX - d.x, d.width, velocity)
    go(next, settleTime((index - next) * d.width - offset, velocity, reduced()))
  }

  if (!count) return null
  return <div className="sw-deck" role="region" aria-label="Outfits" tabIndex={0}
    onKeyDown={e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      go(index + (e.key === 'ArrowLeft' ? -1 : 1))
    }}>
    <div className="sw-window" onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onDragStart={e => e.preventDefault()}
      onPointerCancel={() => go(index)} onLostPointerCapture={e => {
        if (e.target === e.currentTarget && drag.current?.id === e.pointerId) go(index)
      }}
      onClickCapture={e => {
        if (suppressClick.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}>
      {slides.map((slide, i) => Math.abs(i - index) <= 1 &&
        <div key={i} inert={i !== index} aria-hidden={i !== index} className={i === index ? 'sw-slide sw-current' : 'sw-slide'}
          style={{
            '--slide-position': (i - index) * 100 + '%',
            transform: `translateX(calc(var(--slide-position) + ${offset}px)) rotate(${offset / 95}deg)`,
            transitionDuration: `${duration}ms`,
          } as CSSProperties}>{slide}</div>)}
    </div>
    <div className="sw-arrows">
      <button type="button" aria-label="Previous outfit" disabled={!index} onClick={() => go(index - 1)}>←</button>
      <span aria-live="polite" aria-atomic="true">{index + 1} of {count}</span>
      <button type="button" aria-label="Next outfit" disabled={index >= count - 1} onClick={() => go(index + 1)}>→</button>
    </div>
  </div>
}
