import { useCallback, useState } from 'react'
import { Link, useLocation, useSearch } from 'wouter'
import { EmptyState, Notice, Stage, useSwish, type BodyPhoto, type Category, type Item, type Occasion } from '../kit/index.ts'
import { PhotoTile } from '../kit/Stage.tsx'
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
  owned: Item[]
  items: Item[]
  available: Item[]
  photo: BodyPhoto | null
  date: string
  chosen?: Occasion
  changeOccasion: (occasion: Occasion) => void
}

function Daily({ owned, items, available, photo, date, chosen, changeOccasion }: Props) {
  const { problem, refresh } = useSwish()
  const [category, open] = useState<Category>()
  const { occasion, current, outfits, index, wipe, wrapped, show, changeItems,
    problem: fetchProblem, retry } = useOutfits(items, date, chosen)
  const [, navigate] = useLocation()
  const finding = !current && !outfits && !fetchProblem
  const query = new URLSearchParams(useSearch())
  const variant = import.meta.env.DEV && query.get('today')
  const concept = variant === 'b' || variant === 'c' ? variant : 'a'
  const first = query.get('first') === '1' && (!!current || finding)
  query.delete('first')
  const path = query.size ? '/today?' + query : '/today'
  const finish = useCallback(() => navigate(path, { replace: true }), [navigate, path])

  const worn = items.filter(i => current?.itemIds.includes(i.id))
  const choices = category ? ranked(items, worn, category, occasion) : []
  const preparing = photo?.baseUrl && worn.some(i => i.layer.status === 'waiting' || i.layer.status === 'working')
  const next = outfits?.[index + 1] ?? outfits?.[0]
  const priority = [...choices.map(i => i.id), ...(next?.itemIds ?? []), ...items.map(i => i.id)]
  const preload = [...new Set(priority)].filter(id => !current?.itemIds.includes(id))
  const pending = available.some(i => i.reading === 'waiting' || i.reading === 'working')

  function moveTo(i: number) {
    if (first) finish()
    show(i, false)
  }

  return <main className={`today kit-split today-${concept}`} data-first={first} data-flat={!photo?.baseUrl}
    data-preview={!!current || finding}>
    <header>
      {!first && <h1>Wear this today</h1>}
      <Controls occasion={occasion} change={changeOccasion} current={current} />
    </header>
    {finding && <Finding items={items} />}
    {current ? <Preview {...{ current, outfits, index, wipe, items, preload, photo, first, finish, open, concept }} show={moveTo} />
      : outfits && <Stage enlargeable photo={photo} items={available} worn={available.map(i => i.id)} />}
    {!first && <section className="today-panel">
      <Notice onRetry={retry}>{fetchProblem}</Notice>
      <Notice onRetry={refresh}>{problem !== fetchProblem && problem}</Notice>
      {current && <>
        <div className="today-tools">
          <Items {...{ items, worn, occasion, category, open, choices, concept, owned }} change={changeItems} />
          {!!outfits?.length && items.length > 1 && <Another onClick={() => show(index + 1)} />}
        </div>
        <div role="status">{wrapped && "That's all of them. Back to the first."}</div>
      </>}
      {outfits && (!current || items.length === 1) && (pending
        ? <p role="status">Getting your clothes ready</p>
        : <>
          <p>{items.length === 1 ? 'Add more clothes to try more outfits.' : 'Add a top and bottom or a dress to get outfits.'}</p>
          <AddClothes />
        </>)}
      {preparing && <p role="status">Getting your clothes ready</p>}
      {photo?.baseUrl && worn.map(i => i.layer.status === 'failed' &&
        <PhotoTile key={i.id} item={i} onPerson />)}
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
      {...{ owned, items, available, date, chosen, changeOccasion }} />
  }

  return <main className="today kit-split">
    <header><h1>Wear this today</h1></header>
    {state && available.length > 0 &&
      <Stage enlargeable photo={state.photo} items={available} worn={available.map(i => i.id)} />}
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
