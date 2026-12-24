import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { easeOut, ms, reduced } from './motion/motion.ts'
import type { BodyPhoto, Category, Item } from '../../../shared/types.ts'
import { ApiProblem, retryItem } from './api.ts'
import { Button, Notice } from './controls.tsx'
import { itemStatus, outfitLayers } from './layers.ts'
import { BrushStroke, StrokeWipe } from './motion/index.ts'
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
    <img src={item.photoUrl} alt={item.name} loading="lazy" />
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
  return <div className="kit-frame" style={style}>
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
    if (!reduced()) {
      const frame = view.querySelector('.kit-frame')!
      const to = frame.getBoundingClientRect()
      const x = from.left - to.left, y = from.top - to.top
      const transform = `translate(${x}px, ${y}px) scale(${from.height / to.height})`
      frame.animate([{ transform }, { transform: 'none' }], { duration: ms.move, easing: easeOut })
    }
    return () => {
      view.close()
      button.focus({ preventScroll: true })
    }
  }, [open])

  function down(e: PointerEvent) {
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
        onPointerDown={e => { e.stopPropagation(); down(e) }}
        onPointerCancel={() => { start.current = null }}
        onPointerUp={e => {
          const p = start.current
          if (!p) return
          const dy = e.clientY - p.y
          if (dy > 60 && dy > Math.abs(e.clientX - p.x)) setOpen(false)
          if (Math.hypot(e.clientX - p.x, dy) > 6) start.current = null
        }}
        onClick={() => { if (start.current) setOpen(false) }}>
        <div className="kit-frame" style={style}>{children}</div>
        <Button variant="plain" aria-label="Close" onClick={() => setOpen(false)}>×</Button>
      </dialog>, document.body)}
  </>
}

let revealed = false

export function FirstOutfitSweep({ children }: { children: ReactNode }) {
  const [animate] = useState(() => !revealed)
  useEffect(() => { revealed = true }, [])
  return animate ? <StrokeWipe first>{children}</StrokeWipe> : children
}
