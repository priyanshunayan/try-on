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
  const { buy, reason } = verdict
  const title = <h1>{buy ? "We'd buy it" : "We'd skip it"}</h1>
  const outfits = matches.length > 0 && <div className="buy-reason">
    <p>{outfitReason(verdict.outfits.length)}</p>
    <Rail items={[]} matches={<div className="buy-row">
      {matches.map((i, index) => <HopIn key={i.id} index={index}><ItemTile item={i} /></HopIn>)}
    </div>} />
  </div>
  const pictures = <div className="buy-row">{similar.map(i => <ItemTile key={i.id} item={i} />)}</div>
  const duplicates = similar.length > 0 && <div className="buy-reason">
    <p>{similarReason(item.category, verdict.similarIds.length)}</p>
    {buy ? pictures : <SwingAway similar={pictures}><ItemTile item={item} label="New" /></SwingAway>}
  </div>

  return <div className={(buy ? 'buy-yes' : 'buy-no') + (outfits && duplicates ? ' buy-compact' : '')}>
    <div aria-live="polite">
      {buy ? <Stamp>{title}</Stamp> : title}
      <p className="buy-why">{reason}</p>
    </div>
    {buy ? <>{outfits}{duplicates}</> : <>{duplicates}{outfits}</>}
  </div>
}
