import { api, Button, OCCASIONS, useSwish, type Occasion, type Suggestion } from '../../kit/index.ts'
import { HeartDab } from '../../kit/motion/index.ts'
import { sameItems } from './outfit.ts'

const occasions = { everyday: 'Everyday', work: 'For work', evening: 'Evening', weekend: 'Weekend' }

function Save({ outfit }: { outfit: Suggestion }) {
  const { state, update } = useSwish()
  const existing = state?.outfits.find(o => sameItems(o.itemIds, outfit.itemIds))
  const saved = existing?.saved ?? false

  async function toggle() {
    const changes = { saved: !saved }
    const data = { ...outfit, ...changes, reason: outfit.reason || 'You chose these items from your closet.' }
    try {
      await update(s => ({
        ...s,
        outfits: existing
          ? s.outfits.map(o => sameItems(o.itemIds, outfit.itemIds) ? { ...o, ...changes } : o)
          : [{ ...data, id: '' }, ...s.outfits],
      }), () => existing?.id ? api.updateOutfit(existing.id, changes) : api.createOutfit(data))
    } catch {
      // The store rolls back the heart and publishes the error to Today's notice.
    }
  }

  return <Button variant="plain" aria-label="Save outfit" aria-pressed={saved} onClick={toggle}>
    <HeartDab saved={saved} />
  </Button>
}

type Props = { occasion: Occasion; change: (occasion: Occasion) => void; current?: Suggestion }

export function Controls({ occasion, change, current }: Props) {
  return <div className="today-controls">
    <label>
      <select aria-label="Occasion" value={occasion} onChange={e => change(e.target.value as Occasion)}>
        {OCCASIONS.map(value => <option key={value} value={value}>{occasions[value]}</option>)}
      </select>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
        <path d="m5 9 7 7 7-7" stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </label>
    {current && <Save outfit={current} />}
  </div>
}

export function Another({ onClick }: { onClick: () => void }) {
  return <Button variant="secondary" className="today-another" aria-label="Show another outfit" title="Show another outfit" onClick={onClick}>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h2c6 0 7 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 5-3.5m4-5C15.5 7 17 6 19 6h2m-3-3 3 3-3 3" />
    </svg>
    <span className="today-short">Another</span><span className="today-full">Show another outfit</span>
  </Button>
}
