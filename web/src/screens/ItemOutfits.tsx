import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { api, ApiProblem, Button, EmptyState, ItemTile, Notice, Stage, useSwish } from '../kit/index.ts'
import type { Item, State, Suggestion } from '../kit/index.ts'
import { SwipeDeck } from '../kit/motion/index.ts'
import { EditItem } from './closet/EditItem.tsx'
import { availability, inSentence, mainItems, missingClothes } from './closet/outfits.ts'
import { WearToday } from './closet/WearToday.tsx'
import './ItemOutfits.css'

export function ItemOutfits({ id }: { id: string }) {
  const { state, loading, problem, refresh } = useSwish()
  const [, navigate] = useLocation()
  const [editing, setEditing] = useState(false)
  const item = state?.items.find(i => i.id === id && i.list !== 'checking')
  const wishlist = item?.list === 'wishlist'
  const back = wishlist ? '/closet?tab=wishlist' : '/closet'

  return <main className="item-outfits kit-split">
    <header>
      <div className="item-tools">
        <Button variant="plain" aria-label="Close" onClick={() => navigate(back, { replace: true })}>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20">
            <path d="M4 4l12 12M4 16 16 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </Button>
        {item && !wishlist && <Button variant="plain" onClick={() => setEditing(true)}>Edit item</Button>}
      </div>
      {item && <div className="item-title">
        <h1>Outfits with {wishlist ? 'the' : 'your'} {inSentence(item.name)}</h1>
        <ItemTile item={item} label="" />
      </div>}
    </header>
    <div className="item-sheet">
      <Notice onRetry={refresh}>{problem}</Notice>
      {loading && <p role="status">Loading your closet…</p>}
      {state && !item && <EmptyState title="This item is no longer in your closet." />}
      {item && state && <Options item={item} state={state} />}
    </div>
    {item && editing && <EditItem key={item.id} item={item} close={() => setEditing(false)} />}
  </main>
}

function Options({ item, state }: { item: Item; state: State }) {
  const [, navigate] = useLocation()
  const { refresh } = useSwish()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const closet = state.items.filter(i => i.list === 'closet' && !i.inWash && i.reading === 'ready')
  const missing = missingClothes(item, closet)
  const failed = item.reading === 'failed' || item.layer.status === 'failed'

  async function retry() {
    setBusy(true)
    setError('')
    try {
      await api.retryItem(item.id)
      await refresh()
    } catch (error) {
      setError(error instanceof ApiProblem ? error.message : 'Try again.')
    } finally {
      setBusy(false)
    }
  }

  // Layer polling shouldn't reset the deck. Changes to available clothes should.
  const key = JSON.stringify([item.id, item.list, item.category, closet.map(i => [i.id, i.category])])
  return <>
    {failed && <Notice onRetry={busy ? undefined : retry}>{error || item.problem || "Couldn't show this one"}</Notice>}
    {item.reading !== 'ready' ? null : item.inWash ?
      <EmptyState title="In the wash">Edit this item when it’s ready to wear.</EmptyState>
      : missing ? <EmptyState title={missing}>
        <Button variant="blue" onClick={() => navigate('/start/clothes?from=closet')}>Add clothes</Button>
      </EmptyState>
      : <Outfits key={key} item={item} state={state} />}
  </>
}

function Outfits({ item, state }: { item: Item; state: State }) {
  const [outfits, setOutfits] = useState<Suggestion[]>()
  const [index, setIndex] = useState(0)
  const [problem, setProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  const wishlist = item.list === 'wishlist'
  const id = item.id

  useEffect(() => {
    let current = true
    const request = wishlist ? api.getVerdict(id) : api.getSuggestions({ item: id, occasion: 'everyday', count: 3 })
    request.then(result => {
      if (current) setOutfits(result.outfits)
    }).catch(error => {
      if (current) setProblem(error instanceof ApiProblem ? error.message : "Couldn't get outfits. Try again.")
    })
    return () => { current = false }
  }, [id, wishlist, attempt])

  if (problem) return <Notice onRetry={() => { setProblem(''); setAttempt(attempt + 1) }}>{problem}</Notice>
  if (!outfits) return <p role="status">Finding outfits…</p>
  const current = outfits[index]
  if (!current) return <EmptyState title="No outfits with this item yet.">
    {item.category === 'dress' ? 'Try adding shoes, a jacket or a bag.' :
      'Try adding another top, bottom or dress to your closet.'}
  </EmptyState>

  const clothes = state.items.filter(i => current.itemIds.includes(i.id))
  const issue = availability(clothes, current.itemIds.length, wishlist ? id : undefined)
  return <>
    <div className="item-carousel">
      <SwipeDeck index={index} onChange={setIndex}>
        {outfits.map((outfit, i) => <Stage key={outfit.itemIds.join(',')} className="item-stage"
          photo={state.photo} items={state.items} worn={outfit.itemIds}
          preload={[...(outfits[i + 1]?.itemIds ?? []), ...(outfits[i - 1]?.itemIds ?? [])]} />)}
      </SwipeDeck>
      <h2 aria-live="polite">{mainItems(clothes, item)}</h2>
    </div>
    {issue && <p>{issue}</p>}
    {!wishlist && !issue && <WearToday outfit={current} />}
  </>
}
