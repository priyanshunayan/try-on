import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { easeOut, ms, reduced } from './motion/motion.ts'
import type { BodyPhoto, Category, Item } from '../../../shared/types.ts'
import { ApiProblem, retryItem } from './api.ts'
import { Button, Notice } from './controls.tsx'
import { itemStatus, outfitLayers } from './layers.ts'
import { BrushStroke, Photo, StrokeWipe } from './motion/index.ts'
import { useSwap } from './motion/useSwap.ts'
import { refresh } from './state.ts'
import { useDecoded } from './useDecoded.ts'

type StageProps = {
  photo: BodyPhoto | null
  items: readonly Item[]
  worn: readonly string[]
  preload?: readonly string[]
  onFlatItem?: (category: Category) => void
  className?: string
  enlargeable?: boolean
  showExtras?: boolean
  loading?: ReactNode
}

export function PhotoTile({ item, onPerson, onFlatItem }: { item: Item; onPerson: boolean; onFlatItem?: StageProps['onFlatItem'] }) {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState('')
  const failed = item.reading === 'failed' || item.layer.status === 'failed'
  async function retry() {
    setWaiting(true)
    setProblem('')
    try {
      await retryItem(item.id)
      await refresh()
    } catch (error) {
      setProblem(error instanceof ApiProblem ? error.message : 'Try again.')
    } finally {
      setWaiting(false)
    }
  }

  const status = itemStatus(item, onPerson)
  return <div className="kit-photo" data-category={item.category} data-cutout={item.cutOut} data-status={!!status}>
    <Photo src={item.photoUrl} alt={item.name} loading="lazy" busy={!!status && !failed} />
    {onFlatItem && <button type="button" className="kit-flat-item" aria-label={`Change ${item.name}`}
      onClick={() => onFlatItem(item.category)} />}
    <span>{status}</span>
    {failed && <Button variant="secondary" disabled={waiting} onClick={retry}
      aria-label={`Try again with ${item.name}`}>Try again</Button>}
    {problem && <span role="alert">{problem}</span>}
  </div>
}

export function Stage({
  photo, items, worn, preload, enlargeable, onFlatItem, showExtras = true, loading, className = '',
}: StageProps) {
  const next = useMemo(() => outfitLayers(photo, items, worn), [photo, items, worn])
  const { shown, failed, retry } = useDecoded(next, items, preload)
  const person = !!shown?.layers.length
  const stage = useSwap(shown)
  return <div ref={stage} className={`kit-stage ${className}`} aria-busy={shown !== next && !failed.length}>
    <BrushStroke mode="flick" />
    {!shown && !failed.length && loading}
    {person && shown && <Portrait outfit={shown} enlargeable={enlargeable} />}
    {shown && (!person || showExtras) && shown.tiles.length > 0 && <div className={person ? 'kit-extras' : 'kit-flat'} aria-live="polite">
      {shown.tiles.map(item => <PhotoTile key={item.id} item={item} onPerson={person} onFlatItem={!person ? onFlatItem : undefined} />)}
    </div>}
    {failed.length > 0 && <Notice onRetry={retry}>Couldn't show this one</Notice>}
  </div>
}

function Portrait({ outfit, enlargeable }: { outfit: ReturnType<typeof outfitLayers>; enlargeable?: boolean }) {
  const label = `Your outfit. ${outfit.outfit.map(item => item.name).join(', ')}`
  const images = outfit.layers.map(({ url, clipUrl }) => {
    const mask = clipUrl ? `url(${JSON.stringify(clipUrl)}) center / 100% 100% no-repeat` : undefined
    return <img key={url} src={url} alt="" style={{ mask, WebkitMask: mask }} />
  })
  if (!enlargeable) return <div className="kit-frame" role="img" aria-label={label}>{images}</div>

  const picture = <div role="img" aria-label={label}>{images}</div>
  const style = { '--studio-photo': `url(${JSON.stringify(outfit.layers[0]!.url)})` } as CSSProperties
  return <div className="kit-frame kit-portrait" style={style}>
    {picture}
    <Enlarge style={style}>{picture}</Enlarge>
  </div>
}

function Enlarge({ children, style }: { children: ReactNode; style: CSSProperties }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [open, setOpen] = useState(false)

  useLayoutEffect(() => {
    if (!open) return
    const button = trigger.current!
    const view = dialog.current!
    const from = button.getBoundingClientRect()
    view.showModal()
    const frame = view.querySelector<HTMLElement>('.kit-frame')!
    const stop = trackZoom(view, frame, () => setOpen(false))
    if (!reduced()) {
      const to = frame.getBoundingClientRect()
      const x = from.left - to.left + (from.width - to.width) / 2
      const y = from.top - to.top + (from.height - to.height) / 2
      const transform = `translate(${x}px, ${y}px) scale(${from.height / to.height})`
      frame.animate([{ transform }, { transform: 'none' }], { duration: ms.move, easing: easeOut })
    }
    return () => {
      stop()
      view.close()
      button.focus({ preventScroll: true })
    }
  }, [open])

  function down(e: ReactPointerEvent) {
    start.current = e.isPrimary ? { x: e.clientX, y: e.clientY } : null
  }

  return <>
    <button type="button" ref={trigger} className="kit-enlarge" aria-label="Enlarge outfit" aria-haspopup="dialog"
      onPointerDown={down} onPointerCancel={() => { start.current = null }}
      onPointerMove={e => {
        const p = start.current
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) start.current = null
      }}
      onClick={e => { if (!e.detail || start.current) setOpen(true) }}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor"
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5" />
      </svg>
    </button>
    {open && createPortal(
      <dialog ref={dialog} className="kit-closeup" aria-label="Enlarged outfit"
        onCancel={e => { e.preventDefault(); setOpen(false) }}
        onKeyDown={e => {
          e.stopPropagation()
          if (e.key === 'Tab') e.preventDefault()
        }}
        onPointerDown={e => e.stopPropagation()}>
        <div className="kit-frame kit-portrait" style={style}>{children}</div>
        <Button variant="plain" aria-label="Close" onClick={() => setOpen(false)}>×</Button>
      </dialog>, document.body)}
  </>
}

function trackZoom(view: HTMLDialogElement, frame: HTMLElement, close: () => void) {
  const fingers = new Map<number, PointerEvent>()
  let start: PointerEvent | undefined
  let tap: number | undefined
  let twice = false
  let scale = 1, x = 0, y = 0

  function focus() {
    const points = [...fingers.values()]
    const a = points[0]!, b = points[1] ?? a
    return {
      x: (a.clientX + b.clientX - view.clientWidth) / 2,
      y: (a.clientY + b.clientY - view.clientHeight) / 2,
      distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1,
    }
  }

  function zoom(from: ReturnType<typeof focus>, to: typeof from, next: number) {
    const size = Math.min(4, Math.max(1, next))
    const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))
    x = clamp(to.x + (x - from.x) * size / scale, frame.clientWidth * (size - 1) / 2)
    y = clamp(to.y + (y - from.y) * size / scale, frame.clientHeight * (size - 1) / 2)
    scale = size
    frame.style.transform = `translate(${x}px, ${y}px) scale(${size})`
  }

  view.onpointerdown = e => {
    if (e.target !== view) return
    view.setPointerCapture(e.pointerId)
    twice = tap !== undefined
    clearTimeout(tap)
    tap = undefined
    start = fingers.size ? undefined : e
    fingers.set(e.pointerId, e)
  }
  view.onpointermove = e => {
    if (!fingers.has(e.pointerId)) return
    const from = focus()
    fingers.set(e.pointerId, e)
    const to = focus()
    zoom(from, to, scale * to.distance / from.distance)
  }
  view.onpointercancel = e => {
    fingers.delete(e.pointerId)
    start = undefined
  }
  view.onpointerup = e => {
    if (!fingers.has(e.pointerId)) return
    const point = focus()
    fingers.delete(e.pointerId)
    if (!start) return
    const dx = e.clientX - start.clientX, dy = e.clientY - start.clientY
    if (dy > 60 && dy > Math.abs(dx) && (scale === 1 || e.timeStamp - start.timeStamp < 350)) close()
    else if (Math.hypot(dx, dy) < 7) {
      if (twice) {
        const before = frame.style.transform || 'none'
        zoom(point, point, scale > 1 ? 1 : 2.5)
        if (!reduced()) frame.animate([{ transform: before }, { transform: frame.style.transform }],
          { duration: ms.move, easing: easeOut })
      } else tap = window.setTimeout(close, 280)
    }
  }
  return () => clearTimeout(tap)
}

let revealed = false

export function FirstOutfitSweep({ children }: { children: ReactNode }) {
  const [animate] = useState(() => !revealed)
  useEffect(() => { revealed = true }, [])
  return animate ? <StrokeWipe first>{children}</StrokeWipe> : children
}
