import { useState, type KeyboardEvent } from 'react'
import { useLocation, useSearchParams } from 'wouter'
import { Button, EmptyState, Notice, useSwish, type Item } from '../kit/index.ts'
import { TabMarker } from '../kit/motion/index.ts'
import { Rails } from './closet/Rails.tsx'
import { PrivateLink } from './closet/PrivateLink.tsx'
import { SavedOutfits } from './closet/SavedOutfits.tsx'
import { Wishlist } from './closet/Wishlist.tsx'
import './Closet.css'

const tabs = [
  { id: 'clothes', label: 'Clothes' },
  { id: 'saved', label: 'Saved outfits' },
  { id: 'wishlist', label: 'Wishlist' },
]

export function Closet() {
  const { state, loading, problem, refresh } = useSwish()
  const [, navigate] = useLocation()
  const [params, setParams] = useSearchParams()
  const active = tabs.find(tab => tab.id === params.get('tab'))?.id ?? 'clothes'

  function move(event: KeyboardEvent, index: number) {
    const next = { Home: 0, End: tabs.length - 1, ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length }[event.key]
    if (next === undefined) return
    event.preventDefault()
    document.getElementById('tab-' + tabs[next]!.id)?.focus()
    setParams({ tab: tabs[next]!.id }, { replace: true })
  }

  return <main className="closet">
    <header className="closet-head">
      <h1>Closet</h1>
      <Button variant="blue" onClick={() => navigate('/start/clothes?from=closet')}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
          <path d="M10 3v14M3 10h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        Add clothes
      </Button>
    </header>
    <div role="tablist" aria-label="Closet" className="closet-tabs">
      {tabs.map(({ id, label }, index) => <Button key={id} id={'tab-' + id} variant="plain"
        role="tab" aria-selected={id === active} tabIndex={id === active ? 0 : -1}
        aria-controls={'panel-' + id} onKeyDown={event => move(event, index)}
        onClick={() => setParams({ tab: id }, { replace: true })}>
        {label}<TabMarker active={id === active} />
      </Button>)}
    </div>
    <Notice onRetry={refresh}>{problem}</Notice>
    {loading && <p role="status">Loading your closet…</p>}
    {tabs.map(({ id }) => <section key={id} role="tabpanel" id={'panel-' + id}
      aria-labelledby={'tab-' + id} hidden={active !== id}>
      {state && id === 'clothes' && <Clothes items={state.items.filter(item => item.list === 'closet')} />}
      {state && active === id && id === 'saved' && <SavedOutfits state={state} />}
      {state && active === id && id === 'wishlist' && <Wishlist items={state.items} />}
    </section>)}
  </main>
}

function Clothes({ items }: { items: Item[] }) {
  const [, navigate] = useLocation()
  const [link, setLink] = useState(false)

  return <>
    {!items.length && <EmptyState title="Add clothes to your closet">
      Start with a few tops and bottoms. Use a separate photo for each one.
    </EmptyState>}
    {!!items.length && <Rails items={items} />}
    <div className="closet-links">
      <Button variant="plain" onClick={() => setLink(true)}>Open my closet on another device</Button>
      <Button variant="plain" onClick={() => navigate('/start/photo?from=closet')}>Change my photo</Button>
    </div>
    {link && <PrivateLink close={() => setLink(false)} />}
  </>
}
