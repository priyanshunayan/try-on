import { useState } from 'react'
import { Link } from 'wouter'
import { PaintedEdge } from '../../kit/motion/index.ts'
import { Button, ItemTile, Tray, type Item, type Category, type Occasion } from '../../kit/index.ts'
import { switchBase } from './outfit.ts'

const order: Category[] = ['jacket', 'top', 'bottom', 'dress', 'shoes', 'bag', 'accessory']
const labels = { jacket: 'Jacket', top: 'Top', bottom: 'Bottom', dress: 'Dress', shoes: 'Shoes', bag: 'Bag', accessory: 'Accessory' }
const nouns = { jacket: 'jacket', top: 'shirt', bottom: 'trousers', dress: 'dress', shoes: 'shoes', bag: 'bag', accessory: 'accessory' }
const add = { jacket: 'Add a jacket', shoes: 'Add shoes', bag: 'Add a bag', accessory: 'Add an accessory' }

type Props = {
  concept: string
  owned: Item[]
  items: Item[]
  worn: Item[]
  occasion: Occasion
  category?: Category
  open: (category?: Category) => void
  choices: Item[]
  change: (chosen: Item[]) => void
}

export function Items({ concept, owned, items, worn, occasion, category, open, choices, change }: Props) {
  const [menu, setMenu] = useState(false)
  const edit = concept === 'c'
  const extras = (['jacket', 'shoes', 'bag', 'accessory'] as const).filter(slot =>
    !worn.some(i => i.category === slot) && items.some(i => i.category === slot))
  const missing = (['shoes', 'accessory'] as const).filter(slot => !owned.some(i => i.category === slot))
  const more = extras.length > 0 || missing.length > 0
  const other = worn.filter(i => i.category !== category)
  const selected = worn.find(i => i.category === category)
  const optional = category === 'jacket' || category === 'bag' || category === 'shoes' || category === 'accessory'
  const alternate = category && !optional && switchBase(items, worn, occasion)
  const title = optional && !selected ? add[category] : category ? `Change your ${nouns[category]}` : ''

  const tiles = order.map(slot => {
    const item = worn.find(i => i.category === slot)
    if (!item) return null
    return <button key={slot} type="button" className="kit-item" aria-label={labels[slot]} title={item.name}
      data-category={slot} data-cutout={item.cutOut} aria-haspopup="dialog" onClick={() => open(slot)}>
      <img src={item.photoUrl} alt="" />
      {item.tidying && <PaintedEdge />}
      {edit && item.name}
    </button>
  })

  return <>
    {!edit && <div className="today-items" role="group" aria-label="Tap an item to change it">{tiles}</div>}
    {(edit || more) && <Button className="today-more" variant="plain" aria-haspopup="dialog"
      aria-label={edit ? 'Change an item' : 'Add items'} onClick={() => setMenu(true)}>
      {edit ? 'Change an item' : <><span aria-hidden="true">+</span><span>Add items</span></>}
    </Button>}
    <Tray open={menu || !!category} title={title || (edit ? 'Change an item' : 'Add items')}
      onClose={() => { open(); setMenu(false) }}>
      {!category ? <>
        {edit && <div className="today-choices">{tiles}</div>}
        <div className="today-links">
          {extras.map(slot => <Button key={slot} variant="secondary" onClick={() => open(slot)}>{add[slot]}</Button>)}
          {missing.map(slot => <Link key={slot} className="today-link" href="/start/clothes?from=today">
            {slot === 'shoes' ? 'Add shoes' : 'Add sunglasses'}
          </Link>)}
        </div>
      </> : <>
        <div className="today-choices" key={category}>
          {choices.map((item, i) => <div key={item.id}>
            <ItemTile item={item} selected={item === selected} onClick={() => change([...other, item])} />
            {i === 0 && <small>Suggested</small>}
          </div>)}
          {optional && other.length > 0 &&
            <Button variant="plain" className="today-slot" aria-pressed={!selected} onClick={() => change(other)}>
              <span aria-hidden="true">×</span>No {nouns[category]}
            </Button>}
        </div>
        {choices.length === 1 && selected && !optional && !alternate &&
          <p>Add more clothes to get more choices.</p>}
        <div className="today-actions">
          {alternate && <Button variant="secondary" onClick={() => {
            change(alternate)
            open(category === 'dress' ? 'top' : 'dress')
          }}>{category === 'dress' ? 'Switch to a top and bottom' : 'Switch to a dress'}</Button>}
          <Button onClick={() => { open(); setMenu(false) }}>Done</Button>
        </div>
      </>}
    </Tray>
  </>
}
