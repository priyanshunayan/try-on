import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation } from 'wouter'
import { Button, type Category, type Item } from '../../kit/index.ts'
import { itemStatus } from '../../kit/layers.ts'
import { Breeze, HangIn, Photo } from '../../kit/motion/index.ts'
import { reduced } from '../../kit/motion/motion.ts'
import './Rails.css'

const names = {
  new: 'New items', jacket: 'Jackets', top: 'Tops', dress: 'Dresses', bottom: 'Bottoms',
  shoes: 'Shoes', bag: 'Bags', accessory: 'Accessories',
} satisfies Record<Category | 'new', string>

// Heavy cloth moves less in a breeze.
const loose: Partial<Record<Category, number>> = { jacket: .6, top: 1, dress: 1.2, bottom: .75 }

type Kind = keyof typeof names

const kinds = Object.keys(names) as Kind[]
const positions = new Map<Kind, { first: string; left: number }>()

export function Rails({ items }: { items: Item[] }) {
  const groups = Object.groupBy(items, item => item.reading === 'ready' ? item.category : 'new')
  const [entrance] = useState(() => kinds.flatMap(kind => groups[kind] ?? []).slice(0, 8).map(item => item.id))

  return <div className="closet-wall">
    {kinds.map(kind => groups[kind] && <Row key={kind} kind={kind} items={groups[kind]} entrance={entrance} />)}
  </div>
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  const button = event.target as HTMLButtonElement
  const next = { ArrowLeft: button.previousElementSibling, ArrowRight: button.nextElementSibling,
    Home: event.currentTarget.firstElementChild, End: event.currentTarget.lastElementChild }[event.key]
  if (!(next instanceof HTMLButtonElement)) return
  event.preventDefault()
  next.focus()
}

function Row({ kind, items, entrance }: { kind: Kind; items: Item[]; entrance: string[] }) {
  const track = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ before: false, after: false })
  const hanging = ['jacket', 'top', 'dress', 'bottom'].includes(kind)
  const shelf = !hanging && kind !== 'new'
  const first = items[0]!.id

  useLayoutEffect(() => {
    const row = track.current!
    const saved = positions.get(kind)
    row.scrollLeft = saved?.first === first ? saved.left : 0
    let previous = row.scrollLeft
    let timer: ReturnType<typeof setTimeout>
    function measure() {
      const before = row.scrollLeft > 1
      const after = row.scrollWidth - row.clientWidth - row.scrollLeft > 1
      setEdges(old => old.before === before && old.after === after ? old : { before, after })
    }
    function wheel(event: WheelEvent) {
      if (!event.shiftKey || event.deltaX || !event.deltaY || row.scrollWidth <= row.clientWidth) return
      event.preventDefault()
      const step = row.firstElementChild!.clientWidth
      row.scrollBy({ left: Math.sign(event.deltaY) * Math.max(step, Math.abs(event.deltaY)) })
    }
    function scroll() {
      measure()
      positions.set(kind, { first, left: row.scrollLeft })
      if (!hanging || reduced()) return
      const delta = row.scrollLeft - previous
      previous = row.scrollLeft
      if (Math.abs(delta) < 1) return
      row.dataset.lean = delta > 0 ? 'right' : 'left'
      clearTimeout(timer)
      timer = setTimeout(() => delete row.dataset.lean, 80)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    row.addEventListener('scroll', scroll)
    row.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      row.removeEventListener('scroll', scroll)
      row.removeEventListener('wheel', wheel)
      clearTimeout(timer)
      delete row.dataset.lean
    }
  }, [kind, first, hanging, items.length])

  function slide(direction: number) {
    const row = track.current!
    row.scrollBy({ left: direction * row.clientWidth * .8, behavior: reduced() ? 'instant' : 'smooth' })
  }

  return <section className="closet-row" data-kind={kind} aria-labelledby={'row-' + kind}>
    <header>
      <h2 id={'row-' + kind}>{names[kind]} <span>{items.length}</span></h2>
      {(edges.before || edges.after) && <div className="closet-arrows">
        {[-1, 1].map(direction => <Button key={direction} variant="plain"
          aria-label={(direction < 0 ? 'Previous ' : 'Next ') + names[kind].toLowerCase()}
          disabled={direction < 0 ? !edges.before : !edges.after} onClick={() => slide(direction)}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22">
            <path d="M8 4l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </Button>)}
      </div>}
    </header>
    {(hanging || shelf) && <svg aria-hidden="true" className={shelf ? 'closet-shelf' : 'closet-rod'}
      viewBox="0 0 400 10" preserveAspectRatio="none" fill="currentColor">
      {shelf ? <>
        <path d="M0 0H400V8H0Z" fill="var(--cream)" />
        <path d="M0 0H400V1H0ZM0 6Q116 5 227 6T400 5V9Q200 8 0 10Z" />
      </> : <>
        <path d="M0 3Q90 2 210 3T400 2V7Q312 8 183 7T0 8Z" />
        <path d="M0 4Q92 2 233 4L64 4.5ZM280 4L400 3V4Z" fill="var(--paper)" opacity=".6" />
      </>}
    </svg>}
    <div className="closet-track" ref={track} onKeyDown={moveFocus}>
      {items.map(item => <Garment key={item.id} item={item} hanging={hanging} index={entrance.indexOf(item.id)} />)}
    </div>
  </section>
}

function Garment({ item, hanging, index }: { item: Item; hanging: boolean; index: number }) {
  const [, navigate] = useLocation()
  const failed = item.reading === 'failed' || item.layer.status === 'failed'
  const status = itemStatus(item) ?? (item.tidying && 'Getting this ready')
  const clips = item.category === 'bottom' || !item.cutOut
  const busy = !!status && !failed
  const image = useRef<HTMLImageElement>(null)
  const picture = { src: item.photoUrl, alt: '', draggable: false, loading: 'lazy' } as const
  return <button type="button" className="closet-item" onClick={() => navigate('/closet/' + encodeURIComponent(item.id))}
    onAnimationEnd={event => {
      if (event.animationName === 'sw-hang') event.currentTarget.classList.add('closet-settled')
    }}>
    <HangIn index={hanging && index >= 0 ? index : 8}>
      <span className={hanging ? 'closet-display closet-hanging' : 'closet-display'}>
        <span className={item.cutOut ? 'closet-cutout' : 'closet-print'}>
          {hanging && <>
            <svg aria-hidden="true" className="closet-hook" viewBox="0 0 24 26" fill="none"
              stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
              <path d="M5 10C4 0 19 0 19 9C19 16 12 14 12 21V23" />
            </svg>
            {clips ? <span className="closet-clips" /> :
              <svg aria-hidden="true" className="closet-shoulders" viewBox="0 0 80 46" preserveAspectRatio="none">
                <path fill="currentColor" d="M0 37Q2 28 35 2Q40 -2 45 2Q78 28 80 37L76 43Q72 33 42 7H38Q8 33 4 43Z" />
              </svg>}
          </>}
          {hanging && item.cutOut && !busy
            ? <><img {...picture} ref={image} /><Breeze image={image} loose={loose[item.category]} /></>
            : <Photo {...picture} busy={busy} />}
        </span>
      </span>
    </HangIn>
    <span>{item.name}</span>
    {status && <small>{status}</small>}
    {item.inWash && <small>In the wash</small>}
  </button>
}
