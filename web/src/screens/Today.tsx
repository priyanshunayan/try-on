import { useCallback, useState } from 'react'
import { Link, useLocation, useSearch } from 'wouter'
import { EmptyState, Notice, Stage, useSwish, type BodyPhoto, type Category, type Item, type Occasion } from '../kit/index.ts'
import { Another, Controls } from './today/Controls.tsx'
import { Finding } from './today/Finding.tsx'
import { Items } from './today/Items.tsx'
import { Preview } from './today/Preview.tsx'
import { closetKey, localDate, ranked } from './today/outfit.ts'
import { useOutfits } from './today/useOutfits.ts'
import './Today.css'

function AddClothes() {
  return <Link className="kit-button kit-primary" href="/start/clothes">Add clothes</Link>
}

function PhotoNote({ photo }: { photo: BodyPhoto | null }) {
  if (!photo) return <Link className="today-link" href="/start/photo">Add a photo to see this on you</Link>
  if (photo.status === 'failed') return <>
    <Notice>{photo.problem || "Couldn't use this photo."}</Notice>
    <Link className="today-link" href="/start/photo">Try another photo</Link>
  </>
  if (photo.status !== 'ready') return <p className="today-hint">Getting your photo ready</p>
}

type Props = {
  items: Item[]
  available: Item[]
  photo: BodyPhoto | null
  date: string
  chosen?: Occasion
  changeOccasion: (occasion: Occasion) => void
}

function Daily({ items, available, photo, date, chosen, changeOccasion }: Props) {
  const { problem, refresh } = useSwish()
  const [category, open] = useState<Category>()
  const { occasion, current, outfits, index, wipe, wrapped, show, changeItems,
    problem: fetchProblem, retry } = useOutfits(items, date, chosen)
  const [, navigate] = useLocation()
  const finding = !current && !outfits && !fetchProblem
  const first = new URLSearchParams(useSearch()).get('first') === '1' && (!!current || finding)
  const finish = useCallback(() => navigate('/today', { replace: true }), [navigate])

  const worn = items.filter(i => current?.itemIds.includes(i.id))
  const choices = category ? ranked(items, worn, category, occasion) : []
  const next = outfits?.[index + 1] ?? outfits?.[0]
  const priority = [...choices.map(i => i.id), ...(next?.itemIds ?? []), ...items.map(i => i.id)]
  const preload = [...new Set(priority)].filter(id => !current?.itemIds.includes(id))
  const pending = available.some(i => i.reading === 'waiting' || i.reading === 'working')

  function moveTo(i: number) {
    if (first) finish()
    show(i)
  }

  return <main className={first ? 'today kit-split today-first' : 'today kit-split'}>
    <header>
      {!first && <h1>Wear this today</h1>}
      <Controls occasion={occasion} change={changeOccasion} current={current} />
    </header>
    {finding && <Finding items={items} photo={photo} />}
    {current ? <Preview {...{ current, outfits, index, wipe, items, preload, photo, first, finish }} show={moveTo} />
      : outfits && <Stage photo={photo} items={available} worn={available.map(i => i.id)} />}
    {!first && <section className="today-panel">
      <Notice onRetry={retry}>{fetchProblem}</Notice>
      <Notice onRetry={refresh}>{problem !== fetchProblem && problem}</Notice>
      {current && <>
        <Items {...{ items, worn, occasion, category, open, choices }} change={changeItems} />
        <div role="status">{wrapped && "That's all of them. Back to the first."}</div>
        {!!outfits?.length && items.length > 1 && <Another onClick={() => show(index + 1)} />}
      </>}
      {outfits && (!current || items.length === 1) && (pending
        ? <p role="status">Getting your clothes ready</p>
        : <>
          <p>{items.length === 1 ? 'Add more clothes to try more outfits.' : 'Add a top and bottom or a dress to get outfits.'}</p>
          <AddClothes />
        </>)}
      {(current || outfits) && <PhotoNote photo={photo} />}
      {(current ? worn : available).map(item => item.problem && <Notice key={item.id}>{item.problem}</Notice>)}
    </section>}
  </main>
}

export function Today() {
  const { state, problem, refresh } = useSwish()
  const [chosen, changeOccasion] = useState<Occasion>()
  const owned = state?.items.filter(i => i.list === 'closet') ?? []
  const available = owned.filter(i => !i.inWash)
  const items = available.filter(i => i.reading === 'ready')
  const date = localDate()
  if (state && items.length) {
    return <Daily key={date + closetKey(items) + chosen} photo={state.photo}
      {...{ items, available, date, chosen, changeOccasion }} />
  }

  return <main className="today kit-split">
    <header><h1>Wear this today</h1></header>
    {state && available.length > 0 &&
      <Stage photo={state.photo} items={available} worn={available.map(i => i.id)} />}
    <section className="today-panel">
      <Notice onRetry={refresh}>{problem}</Notice>
      {!state && !problem && <p role="status">Opening your closet…</p>}
      {state && !owned.length && <EmptyState title="Add clothes to your closet">
        <p>Start with a few tops and bottoms.</p><AddClothes />
      </EmptyState>}
      {!!owned.length && !available.length && <EmptyState title="Everything is in the wash">
        <p>Mark clothes as ready when they’re out of the wash.</p>
        <Link className="kit-button kit-primary" href="/closet">Open your closet</Link>
      </EmptyState>}
      {available.map(item => item.problem && <Notice key={item.id}>{item.problem}</Notice>)}
      {!!available.length && <Link className="today-link" href="/closet">Open your closet</Link>}
    </section>
  </main>
}
