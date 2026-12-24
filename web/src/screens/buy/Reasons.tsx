import { Link } from 'wouter'
import { ItemTile, type Item, type Verdict } from '../../kit/index.ts'
import { HopIn, Rail, Stamp, SwingAway } from '../../kit/motion/index.ts'
import { comparisons, outfitReason, similarReason } from './verdict.ts'

type Props = { item: Item; closet: Item[]; verdict: Verdict; small: boolean }

export function Reasons({ item, closet, verdict, small }: Props) {
  if (small) return <>
    <h1 aria-live="polite">Swish needs a few clothes in your closet first.</h1>
    <Link href="/start/clothes" className="kit-button kit-secondary">Add clothes</Link>
  </>

  const { matches, similar } = comparisons(closet, verdict)
  const { buy } = verdict
  const title = <h1>{buy ? "We'd buy it" : "We'd skip it"}</h1>
  const outfits = <div className={verdict.outfits.length > 1 ? 'buy-reason buy-good' : 'buy-reason'}>
    <p>{outfitReason(verdict)}</p>
    {matches.length > 0 && <Rail items={[]} matches={
      <div className="buy-row">
        {matches.map((i, index) => <HopIn key={i.id} index={index}><ItemTile item={i} /></HopIn>)}
      </div>
    } />}
  </div>
  const pictures = <div className="buy-row">
    {similar.map(i => <ItemTile key={i.id} item={i} />)}
  </div>
  const summary = <p>{similarReason(item.category, verdict.similarIds.length)}</p>
  const duplicates = <div className="buy-reason">
    {(buy || similar.length > 0) && summary}
    {buy ? pictures : <SwingAway similar={similar.length ? pictures : summary}>
      <ItemTile item={item} label="New" />
    </SwingAway>}
  </div>

  const compact = matches.length > 0 && (similar.length > 0 || !buy)
  return <div className={(buy ? 'buy-yes' : 'buy-no') + (compact ? ' buy-compact' : '')}>
    <div aria-live="polite">{buy ? <Stamp>{title}</Stamp> : title}</div>
    {buy ? outfits : duplicates}
    {buy ? duplicates : outfits}
  </div>
}
