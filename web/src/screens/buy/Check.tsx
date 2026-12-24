import { useEffect, useRef, useState } from 'react'
import { api, Button, CATEGORIES, Notice, Tray, useSwish } from '../../kit/index.ts'
import type { Category, Item, ItemList, State, Verdict } from '../../kit/index.ts'
import { flyTo, WriteIn } from '../../kit/motion/index.ts'
import { Preview } from './Preview.tsx'
import { Reasons } from './Reasons.tsx'
import { categoryChange, categoryQuestion, comparisonCloset, labels, limitMessage, message } from './verdict.ts'

type Props = {
  state: State
  item?: Item
  preview?: string
  uploadError?: string
  retryUpload: () => void
  onSaved: (item: Item) => void
  saved?: ItemList
  another: () => void
}

function useVerdict(item: Item | undefined, closet: Item[], saved?: ItemList) {
  const [answer, setAnswer] = useState<{ key: string; verdict?: Verdict; error?: string }>()
  const [attempt, setAttempt] = useState(0)
  const id = item?.reading === 'ready' ? item.id : undefined
  // Layer updates shouldn't restart the check or reset the selected outfit.
  const key = JSON.stringify([id, item?.category, closet.map(i => [i.id, i.category]), attempt])
  useEffect(() => {
    if (!id || saved) return
    let current = true
    api.getVerdict(id).then(
      verdict => { if (current) setAnswer({ key, verdict }) },
      error => { if (current) setAnswer({ key, error: message(error) }) },
    )
    return () => { current = false }
  }, [id, key, saved])
  return { ...(saved || answer?.key === key ? answer : undefined), retry: () => setAttempt(n => n + 1) }
}

export function Check({ state, item, preview, uploadError, retryUpload, onSaved, saved, another }: Props) {
  const { refresh, problem } = useSwish()
  const [changing, setChanging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ text: string; retry: () => void }>()
  const picture = useRef<HTMLImageElement>(null)
  const { closet, small } = comparisonCloset(state.items, item?.id)
  const { verdict, error, retry } = useVerdict(item, closet, saved)
  const failed = item?.reading === 'failed'
  const waiting = !item || item.reading !== 'ready'
  const blocked = waiting && !state.aiAvailable && !failed
  const issue = failure?.text || uploadError || error || problem ||
    (failed && (item.problem || 'We couldn’t read this photo.')) ||
    (blocked && limitMessage)

  async function write(action: () => Promise<unknown>) {
    setBusy(true)
    setFailure(undefined)
    try {
      await action()
      await refresh()
    } catch (error) {
      setFailure({ text: message(error), retry: () => write(action) })
    } finally {
      setBusy(false)
    }
  }

  function change(category: Category) {
    setChanging(false)
    if (!item || item.category === category) return
    void write(() => api.updateItem(item.id, categoryChange(item, category)))
  }

  function save(list: 'closet' | 'wishlist') {
    if (!item) return
    void write(async () => {
      const result = await api.updateItem(item.id, { list })
      onSaved(result)
      const tab = document.querySelector<HTMLAnchorElement>('.kit-nav a[href="/closet"]')
      if (picture.current && tab) flyTo(picture.current, tab)
    })
  }

  function tryAgain() {
    if (failure) return failure.retry()
    if (uploadError) return retryUpload()
    if (error) return retry()
    if (failed && item && !problem) return write(() => api.retryItem(item.id))
    return refresh()
  }
  const next = <Button disabled={busy} variant={verdict && (verdict.buy || small) && !saved ? 'plain' : 'primary'}
    onClick={another}>Check another item</Button>
  const wishlist = <Button disabled={busy} variant={small || verdict?.buy ? 'primary' : 'secondary'}
    onClick={() => save('wishlist')}>Save to wishlist</Button>

  return <>
    {item?.reading === 'ready' && <div className="buy-tag">
      <img ref={picture} src={item.photoUrl} alt="" />
      <WriteIn>{item.name}</WriteIn>
    </div>}
    <Preview state={state} item={item} src={preview ?? item?.photoUrl} closet={closet}
      verdict={verdict} stopped={!!issue} />
    <section className="buy-sheet">
      <Notice onRetry={busy ? undefined : tryAgain}>{issue}</Notice>
      {item && verdict ? <>
        <Reasons item={item} closet={closet} verdict={verdict} small={small} />
        {saved ? <>
          <p className="buy-saved" role="status">{saved === 'closet' ? 'Added to your closet.' : 'Saved to your wishlist.'}</p>
          {next}
        </> : <>
          <div className="buy-actions">
            {small ? wishlist : verdict.buy ? <>
              {wishlist}
              <Button variant="secondary" disabled={busy} onClick={() => save('closet')}>Add to closet</Button>
            </> : <>{next}{wishlist}</>}
          </div>
          <div className="buy-links">
            <Button variant="plain" className="buy-change" disabled={busy} onClick={() => setChanging(true)}>
              {categoryQuestion(item.category)} <u>Change it</u>
            </Button>
            {(verdict.buy || small) && next}
          </div>
          <Tray open={changing} onClose={() => setChanging(false)} title="What is it?">
            <div className="buy-options">
              {CATEGORIES.map(c => <Button key={c} variant={item.category === c ? 'blue' : 'secondary'}
                aria-pressed={item.category === c} onClick={() => change(c)}>{labels[c]}</Button>)}
            </div>
          </Tray>
        </>}
        <p className="buy-note">Swish can't tell you which size to buy or how it will fit.</p>
      </> : !issue && <h1 role="status">{!item ? 'Adding your photo' : waiting ? 'Reading your photo' : 'Checking your closet'}</h1>}
      {issue && !verdict && next}
    </section>
  </>
}
