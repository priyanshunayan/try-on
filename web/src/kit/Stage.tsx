import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { BodyPhoto, Item } from '../../../shared/types.ts'
import { ApiProblem, retryItem } from './api.ts'
import { Button, Notice } from './controls.tsx'
import { itemStatus, outfitLayers } from './layers.ts'
import { BrushStroke, StrokeWipe } from './motion/index.ts'
import { useSwap } from './motion/useSwap.ts'
import { refresh } from './state.ts'
import { useDecoded } from './useDecoded.ts'

type StageProps = {
  photo: BodyPhoto | null
  items: readonly Item[]
  worn: readonly string[]
  preload?: readonly string[]
  className?: string
}

function PhotoTile({ item, onPerson }: { item: Item; onPerson: boolean }) {
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState('')
  const failed = item.reading === 'failed' || item.layer.status === 'failed'
  async function retry() {
    setWaiting(true)
    setProblem('')
    try {
      await retryItem(item.id)
      await refresh()
    } catch (error) {
      setProblem(error instanceof ApiProblem ? error.message : 'Try again.')
    } finally {
      setWaiting(false)
    }
  }

  return <div className="kit-photo">
    <img src={item.photoUrl} alt={item.name} loading="lazy" />
    <span>{itemStatus(item, onPerson)}</span>
    {failed && <Button variant="secondary" disabled={waiting} onClick={retry}
      aria-label={`Try again with ${item.name}`}>Try again</Button>}
    {problem && <span role="alert">{problem}</span>}
  </div>
}

export function Stage({ photo, items, worn, preload, className = '' }: StageProps) {
  const next = useMemo(() => outfitLayers(photo, items, worn), [photo, items, worn])
  const { shown, failed, retry } = useDecoded(next, items, preload)
  const person = !!shown?.layers.length
  const stage = useSwap(shown)
  return <div ref={stage} className={`kit-stage ${className}`} aria-busy={shown !== next && !failed.length}>
    <BrushStroke mode="flick" />
    {person && shown && <div className="kit-frame" role="img"
      aria-label={`Your outfit. ${shown.outfit.map(item => item.name).join(', ')}`}>
      {shown.layers.map(({ url, clipUrl }) => {
        const mask = clipUrl ? `url(${JSON.stringify(clipUrl)}) center / 100% 100% no-repeat` : undefined
        return <img key={url} src={url} alt="" style={{ mask, WebkitMask: mask }} />
      })}
    </div>}
    {shown && shown.tiles.length > 0 && <div className={person ? 'kit-extras' : 'kit-flat'} aria-live="polite">
      {shown.tiles.map(item => <PhotoTile key={item.id} item={item} onPerson={person} />)}
    </div>}
    {failed.length > 0 && <Notice onRetry={retry}>Couldn't show this one</Notice>}
  </div>
}

let revealed = false

export function FirstOutfitSweep({ children }: { children: ReactNode }) {
  const [animate] = useState(() => !revealed)
  useEffect(() => { revealed = true }, [])
  return animate ? <StrokeWipe first>{children}</StrokeWipe> : children
}
