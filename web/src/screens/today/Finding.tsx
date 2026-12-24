import type { ReactNode } from 'react'
import type { Item } from '../../kit/index.ts'
import { BrushStroke, Hanger } from '../../kit/motion/index.ts'
import './Finding.css'

function picks(items: Item[]) {
  const lead = items.find(i => i.category === 'top') ?? items.find(i => i.category === 'dress') ?? items[0]!
  const choices = items.filter(i => {
    if (i.category === lead.category) return false
    if (lead.category === 'dress') return i.category !== 'top' && i.category !== 'bottom'
    return i.category !== 'dress'
  })
  const match = choices.find(i => i.category === 'bottom') ?? choices[0]
  const similar = items.filter(i => i.category === lead.category)
  if (!match) return similar.slice(0, 3)
  const matches = choices.filter(i => i.category === match.category)
  if (matches.length > 1) return [lead, ...matches.slice(0, 2)]
  if (similar.length > 1) return [match, ...similar.slice(0, 2)]
  return [lead, match, ...choices.filter(i => i !== match).slice(0, 1)]
}

export function Hanging({ items }: { items: Item[] }) {
  const clothes = picks(items)
  return <div className="finding-clothes" aria-hidden="true">
    {clothes.map((item, i) => <div className="finding-item" data-swap={clothes.length === 3 && i > 0} key={item.id}>
      <Hanger />
      <div className="kit-photo" data-cutout={item.cutOut}><img src={item.photoUrl} alt="" /></div>
    </div>)}
  </div>
}

export function Finding({ items, wait }: { items: Item[]; wait: ReactNode }) {
  return <>
    <div className="kit-stage finding"><Hanging items={items} /></div>
    <div className="today-reason finding-copy" role="status">
      <span>Finding an outfit for you…</span>
      <BrushStroke mode="still" />
      {wait}
    </div>
  </>
}
