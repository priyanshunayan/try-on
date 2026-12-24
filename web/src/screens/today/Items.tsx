import { Button, ItemTile, Tray, type Item, type Category, type Occasion } from '../../kit/index.ts'
import { switchBase } from './outfit.ts'

const order: Category[] = ['jacket', 'top', 'bottom', 'dress', 'shoes', 'bag', 'accessory']
const labels = { jacket: 'Jacket', top: 'Top', bottom: 'Bottom', dress: 'Dress', shoes: 'Shoes', bag: 'Bag', accessory: 'Accessory' }
const nouns = { jacket: 'jacket', top: 'shirt', bottom: 'trousers', dress: 'dress', shoes: 'shoes', bag: 'bag', accessory: 'accessory' }
const add = { jacket: 'Add a jacket', shoes: 'Add shoes', bag: 'Add a bag', accessory: 'Add an accessory' }

type Props = {
  items: Item[]
  worn: Item[]
  occasion: Occasion
  category?: Category
  open: (category?: Category) => void
  choices: Item[]
  change: (chosen: Item[]) => void
}

export function Items({ items, worn, occasion, category, open, choices, change }: Props) {
  const other = worn.filter(i => i.category !== category)
  const selected = worn.find(i => i.category === category)
  const optional = category === 'jacket' || category === 'bag' || category === 'shoes' || category === 'accessory'
  const alternate = category && !optional && switchBase(items, worn, occasion)
  const title = optional && !selected ? add[category] : category ? `Change your ${nouns[category]}` : ''

  return <>
    <p className="today-hint">Tap an item to change it</p>
    <div className="today-items">
      {order.map(slot => {
        const item = worn.find(i => i.category === slot)
        if (item) return <ItemTile key={slot} item={item} label={labels[slot]}
          selected={category === slot} onClick={() => open(slot)} />
        if ((slot === 'jacket' || slot === 'shoes' || slot === 'bag' || slot === 'accessory') && items.some(i => i.category === slot)) {
          return <Button variant="plain" className="today-slot" key={slot} onClick={() => open(slot)}>
            <span aria-hidden="true">+</span>{add[slot]}
          </Button>
        }
      })}
    </div>
    <Tray open={!!category} title={title} onClose={() => open()}>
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
        <Button onClick={() => open()}>Done</Button>
      </div>
    </Tray>
  </>
}
