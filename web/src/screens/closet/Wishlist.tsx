import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { api, Button, EmptyState, ItemTile, useSwish, type Item } from '../../kit/index.ts'
import { flyTo } from '../../kit/motion/index.ts'

export function Wishlist({ items }: { items: Item[] }) {
  const [, navigate] = useLocation()
  const { update } = useSwish()
  const [flying, setFlying] = useState('')
  const wishlist = items.filter(i => i.list === 'wishlist' || i.id === flying)

  // flyTo cancels if its source leaves the DOM during the flight.
  useEffect(() => {
    if (!flying) return
    const timer = setTimeout(() => setFlying(''), 400)
    return () => clearTimeout(timer)
  }, [flying])

  async function buy(id: string, image?: HTMLImageElement | null) {
    const tab = document.getElementById('tab-clothes')
    const target = tab && tab.getBoundingClientRect().top >= 0 ? tab :
      document.querySelector<HTMLAnchorElement>('.kit-nav a[href="/closet"]')
    if (image && target) {
      flyTo(image, target)
      setFlying(id)
    }
    try {
      await update(s => ({
        ...s, items: s.items.map(i => i.id === id ? { ...i, list: 'closet' } : i),
      }), () => api.updateItem(id, { list: 'closet' }))
    } catch {
      setFlying('')
    }
  }

  async function remove(id: string) {
    try {
      await update(s => ({ ...s, items: s.items.filter(i => i.id !== id) }), () => api.deleteItem(id))
    } catch {
      // Closet shows the store error after rollback.
    }
  }

  return <>
    {!wishlist.some(i => i.list === 'wishlist') && <EmptyState title="Your wishlist is empty">
      Save items from “Should I buy this?” to see them here.
    </EmptyState>}
    <div className="closet-wishes">
      {wishlist.map(item =>
        <article key={item.id} hidden={item.list !== 'wishlist'}>
          <ItemTile item={item} className={item.cutOut ? 'closet-cutout-tile' : ''}
            onClick={() => navigate('/closet/' + encodeURIComponent(item.id))} />
          <Button variant="secondary" onClick={event =>
            buy(item.id, event.currentTarget.parentElement?.querySelector('img'))}>I bought this</Button>
          <Button variant="plain" aria-label={'Remove ' + item.name + ' from wishlist'}
            onClick={() => remove(item.id)}>Remove</Button>
        </article>)}
    </div>
  </>
}
