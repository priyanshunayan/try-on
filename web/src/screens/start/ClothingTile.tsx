import { useEffect, useState } from 'react'
import { Button, ItemTile, Notice, type Item } from '../../kit/index.ts'
import { errorMessage } from './visit.tsx'
import type { Local } from './uploads.ts'

type FailureProps = {
  problem: string
  retry: () => void
  remove: () => void
  busy?: boolean
}

function Failure({ problem, retry, remove, busy }: FailureProps) {
  return <div className="start-failure">
    <Notice>{problem}</Notice>
    <Button variant="secondary" disabled={busy} onClick={retry}>Try again</Button>
    <Button variant="plain" disabled={busy} onClick={remove}>Remove</Button>
  </div>
}

export function LocalTile({ entry, retry, remove }: { entry: Local; retry: () => void; remove: () => void }) {
  const { key, problem } = entry
  useEffect(() => () => URL.revokeObjectURL(key), [key])

  return <div className="start-tile">
    <div className="start-local">
      <img src={key} alt={entry.file.name} />
      {!problem && 'Uploading…'}
    </div>
    {problem && <Failure problem={problem} retry={retry} remove={remove} />}
  </div>
}

type TileProps = { item: Item; onChange: (deleting: boolean) => Promise<void> }

export function ClothingTile({ item, onChange }: TileProps) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const failed = item.reading === 'failed' || item.layer.status === 'failed'

  async function change(remove: boolean) {
    setBusy(true)
    setFailure('')
    try {
      await onChange(remove)
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return <div className="start-tile">
    <ItemTile key={item.reading === 'failed' ? 'failed' : 'item'} item={item}
      label={item.reading === 'ready' ? item.name : ''} />
    {failed && <Failure problem={failure || item.problem || 'We couldn’t get this ready.'}
      busy={busy} retry={() => change(false)} remove={() => change(true)} />}
  </div>
}
