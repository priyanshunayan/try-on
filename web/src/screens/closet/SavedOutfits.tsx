import { useState } from 'react'
import { api, Button, EmptyState, Stage, Tray, useSwish, type State } from '../../kit/index.ts'
import { HeartDab } from '../../kit/motion/index.ts'
import { availability, hadRemoval, mainItems, setRemoval } from './outfits.ts'
import { WearToday } from './WearToday.tsx'

export function SavedOutfits({ state }: { state: State }) {
  const { update } = useSwish()
  const [open, setOpen] = useState('')
  const saved = state.outfits.filter(outfit => outfit.saved)

  async function unsave(id: string) {
    setOpen('')
    try {
      await update(s => ({
        ...s, outfits: s.outfits.map(o => o.id === id ? { ...o, saved: false } : o),
      }), () => api.updateOutfit(id, { saved: false }))
      setRemoval(id, false)
    } catch {
      // The store restores the outfit and Closet shows the error.
    }
  }

  if (!saved.length) return <EmptyState title="No saved outfits yet">
    Tap the heart on Today to save an outfit.
  </EmptyState>

  return <div className="closet-saved">
    {saved.map(outfit => {
      const items = state.items.filter(item => outfit.itemIds.includes(item.id))
      const title = mainItems(items)
      const issue = availability(items, outfit.itemIds.length) ||
        (hadRemoval(outfit.id) && 'An item was removed from this outfit.')
      return <article key={outfit.id}>
        <Button className="closet-preview" variant="plain" onClick={() => setOpen(outfit.id)}>
          <span className="closet-photos">
            {items.map(item => <img key={item.id} data-cut-out={item.cutOut || undefined} src={item.photoUrl} loading="lazy" alt="" />)}
          </span>
          {title}
          {issue && <small>{issue}</small>}
        </Button>
        <Button variant="plain" aria-label={'Unsave ' + title} aria-pressed onClick={() => unsave(outfit.id)}>
          <HeartDab saved />
        </Button>
        {open === outfit.id && <Tray open title={title} onClose={() => setOpen('')}>
          {!!items.length && <Stage className="closet-preview-stage" photo={state.photo} items={state.items}
            worn={outfit.itemIds} />}
          {issue ? <p>{issue}</p> : <>
            <p>{outfit.reason}</p>
            <WearToday outfit={outfit} />
          </>}
          <Button variant="plain" onClick={() => unsave(outfit.id)}>Unsave</Button>
        </Tray>}
      </article>
    })}
  </div>
}
