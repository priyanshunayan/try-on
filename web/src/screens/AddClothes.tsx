import { Button, Notice, PhotoPicker, useSwish } from '../kit/index.ts'
import { HangIn } from '../kit/motion/index.ts'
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
  const rows = [...added, ...previous.filter(({ item }) =>
    !origin || item.reading === 'failed' || item.layer.status === 'failed')]
  const missing = origin ? '' : missingClothes(items)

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
    <p>Start with a few tops and bottoms.<br />Use a separate photo for each one.</p>
    {problem && <Notice onRetry={refresh}>{problem}</Notice>}
    {!state && !problem && <p role="status">Loading…</p>}
    {state?.photo && <PhotoStatus photo={state.photo} items={items} replace={() => go('/start/photo' + query)} />}
    {state && <div className="start-grid" aria-live="polite">
      {rows.map((row, index) => <HangIn key={row.key} index={row.index ?? index}>
        {'file' in row
          ? <LocalTile entry={row} retry={() => retry(row)} remove={() => remove(row.key)} />
          : <ClothingTile item={row.item} onChange={deleting => change(row, deleting)} />}
      </HangIn>)}
      <PhotoPicker multiple onPick={pick} label={<>
        <span><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
          <path d="M7 17h20M17 7v20" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
        </svg></span>
        {rows.length ? 'Add more' : 'Choose photos'}
      </>} />
    </div>}
    <footer>
      <p role="status">{missing}</p>
      <Button disabled={!!missing} onClick={finish}>{origin ? 'Done' : 'Show me an outfit'}</Button>
    </footer>
  </main>
}
