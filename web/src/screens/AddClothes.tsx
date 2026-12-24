import { Button, Notice, PhotoPicker, useSwish, Wait } from '../kit/index.ts'
import { HangIn, Hanger } from '../kit/motion/index.ts'
import { ClothingTile, LocalTile } from './start/ClothingTile.tsx'
import { PhotoStatus } from './start/PhotoStatus.tsx'
import { missingClothes, useUploads } from './start/uploads.ts'
import { markStarted, useVisit } from './start/visit.tsx'
import './AddClothes.css'

export function AddClothes() {
  const { state, problem, refresh } = useSwish()
  const items = state?.items ?? []
  const { added, previous, pick, retry, remove, change, sending } = useUploads(items, refresh)
  const { origin, query, go, close } = useVisit(sending)
  // Items from one screenshot share the moment it was added.
  const batch = new Set(added.map(row => 'item' in row && row.item.createdAt))
  const rows = [...added, ...previous.filter(({ item }) =>
    !origin || batch.has(item.createdAt) || item.reading === 'failed' || item.layer.status === 'failed')]
  const missing = origin ? '' : missingClothes(items)
  const reading = items.some(i => i.list === 'closet' && (i.reading === 'waiting' || i.reading === 'working'))
  const busy = !!missing && (sending || (reading && !!state?.aiAvailable))

  function finish() {
    if (origin) return go(origin)
    markStarted()
    go('/today?first=1')
  }

  return <main className="start start-clothes">
    <header>
      <h1>Add clothes <br />to your closet</h1>
      {close}
    </header>
    <p>Start with a few tops and bottoms. A screenshot of past orders works too.</p>
    {problem && <Notice onRetry={refresh}>{problem}</Notice>}
    {!state && !problem && <p role="status">Loading…</p>}
    {state?.photo && <PhotoStatus photo={state.photo} items={items} replace={() => go('/start/photo' + query)} />}
    {state && <div className="start-grid" aria-live="polite">
      <PhotoPicker multiple onPick={pick} label={<>
        <span><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
          <path d="M7 17h20M17 7v20" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
        </svg></span>
        {rows.length ? 'Add more' : 'Choose photos'}
      </>} />
      {rows.map((row, index) => <HangIn key={row.key} index={row.index ?? index}>
        {'file' in row
          ? <LocalTile entry={row} retry={() => retry(row)} remove={() => remove(row.key)} />
          : <ClothingTile item={row.item} onChange={deleting => change(row, deleting)} />}
      </HangIn>)}
    </div>}
    <footer>
      <Wait state={state} sending={sending} />
      {!busy && missing && <p role="status">{missing}</p>}
      <Button disabled={!!missing} aria-busy={busy} onClick={finish}>
        {busy ? <><Hanger />Getting clothes ready…</> : origin ? 'Done' : 'Show me an outfit'}
      </Button>
    </footer>
  </main>
}
