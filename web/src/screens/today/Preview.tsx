import { useEffect } from 'react'
import { Button, FirstOutfitSweep, Stage, type BodyPhoto, type Category, type Item, type Suggestion } from '../../kit/index.ts'
import { Hanging } from './Finding.tsx'
import { BrushStroke, StrokeWipe, SwipeDeck } from '../../kit/motion/index.ts'

type Props = {
  concept: string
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

export function Preview({ current, outfits = [], index, show, wipe, items, preload, photo, first, finish, open, concept }: Props) {
  useEffect(() => {
    if (!first) return
    const timer = window.setTimeout(() => {
      if (!document.querySelector('.kit-closeup[open]')) finish()
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [first, finish])

  const count = current.itemIds.length
  const accessories = concept === 'c' && photo?.baseUrl
    ? items.filter(item => current.itemIds.includes(item.id) && (item.category === 'bag' || item.category === 'accessory'))
    : []
  // Closet can send an outfit outside this batch. Its next slide is suggestion zero.
  const offset = index < 0 ? 1 : 0
  const slides = offset ? [current, ...outfits] : [...outfits]
  // SwipeDeck stops at the end. A final copy lets a forward swipe wrap like the button.
  if (outfits.length && items.length > 1) slides.push(outfits[0]!)
  const deck = <SwipeDeck index={index + offset} onChange={i => show(i - offset)}>
    {slides.map((outfit, i) => {
      const active = i === index + offset
      return <Stage key={i} enlargeable onFlatItem={first ? undefined : open} photo={photo} items={items}
        showExtras={first} loading={active && <Hanging items={items} />}
        worn={active ? current.itemIds : outfit.itemIds}
        preload={active ? preload : undefined} />
    })}
  </SwipeDeck>

  if (first) return <>
    <FirstOutfitSweep>{deck}</FirstOutfitSweep>
    <div className="today-first-copy">
      <h1>Here's your first outfit</h1>
      <p>{count} {count === 1 ? 'item' : 'items'} from your closet</p>
      <Button variant="plain" aria-label="Continue to Today" onClick={finish}>→</Button>
    </div>
  </>

  return <div className={wipe ? 'today-preview paging' : 'today-preview'}>
    <StrokeWipe replay={wipe}>
      {deck}
      <div className="today-reason" data-long={current.reason.length > 68} aria-live="polite">
        {concept === 'c' && index >= 0 && outfits.length > 0 && <div className="today-count">
          {String(index + 1).padStart(2, '0')} <span>/ {String(outfits.length).padStart(2, '0')}</span>
        </div>}
        <p>{current.reason.replaceAll('T-shirt', 'T‑shirt')}</p>
        {concept === 'c' && <BrushStroke mode="still" />}
        {accessories.map(item => <button key={item.id} className="today-extra" type="button"
          aria-label={`Change ${item.name}`} onClick={() => open(item.category)}>
          <img src={item.photoUrl} alt="" />
        </button>)}
      </div>
    </StrokeWipe>
  </div>
}
