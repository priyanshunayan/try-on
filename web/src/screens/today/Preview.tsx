import { useEffect, type ReactNode } from 'react'
import { Button, FirstOutfitSweep, Stage, type BodyPhoto, type Category, type Item, type Suggestion } from '../../kit/index.ts'
import { Hanging } from './Finding.tsx'
import { BrushStroke, StrokeWipe, SwipeDeck, WriteIn } from '../../kit/motion/index.ts'

type Props = {
  opinionState?: 'asking' | 'answered'
  wait: ReactNode
  open: (category: Category) => void
  current: Suggestion
  outfits?: Suggestion[]
  index: number
  show: (index: number) => void
  wipe: number
  items: Item[]
  preload: string[]
  photo: BodyPhoto | null
  first: boolean
  finish: () => void
}

export function Preview({ current, outfits = [], index, show, wipe, items, preload, photo, first, finish, open, opinionState, wait }: Props) {
  useEffect(() => {
    if (!first) return
    const timer = window.setTimeout(() => {
      if (!document.querySelector('.kit-closeup[open]')) finish()
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [first, finish])

  const count = current.itemIds.length
  // Closet can send an outfit outside this batch. Its next slide is suggestion zero.
  const offset = index < 0 ? 1 : 0
  const slides = offset ? [current, ...outfits] : [...outfits]
  // SwipeDeck stops at the end. A final copy lets a forward swipe wrap like the button.
  if (outfits.length && items.length > 1) slides.push(outfits[0]!)
  const deck = <SwipeDeck index={index + offset} onChange={i => show(i - offset)}>
    {slides.map((outfit, i) => {
      const active = i === index + offset
      return <Stage key={i} enlargeable onFlatItem={first ? undefined : open} photo={photo} items={items}
        showExtras={false} loading={active && <Hanging items={items} />}
        worn={active ? current.itemIds : outfit.itemIds}
        preload={active ? preload : undefined} />
    })}
  </SwipeDeck>

  if (first) return <>
    <FirstOutfitSweep>{deck}</FirstOutfitSweep>
    <div className="today-first-copy">
      <h1>Here's your first outfit</h1>
      <p>{count} {count === 1 ? 'item' : 'items'} from your closet</p>
      {wait}
      <Button variant="plain" aria-label="Continue to Today" onClick={finish}>→</Button>
    </div>
  </>

  return <div className={wipe ? 'today-preview paging' : 'today-preview'}>
    <StrokeWipe replay={wipe}>
      {deck}
      <div className="today-reason" data-long={current.reason.length > 80}>
        <div aria-live="polite">
          {opinionState === 'asking' ? <div className="today-asking">Checking the outfit…<BrushStroke /></div>
            : <p>{opinionState === 'answered' ? <WriteIn>{current.reason}</WriteIn> : current.reason}</p>}
        </div>
        {wait}
      </div>
    </StrokeWipe>
  </div>
}
