import { useEffect, useState } from 'react'
import { ItemTile, Stage, type Item, type State, type Verdict } from '../../kit/index.ts'
import { Hanger, Rail, SwipeDeck } from '../../kit/motion/index.ts'

type Props = {
  state: State
  closet: Item[]
  item?: Item
  src?: string
  verdict?: Verdict
  stopped: boolean
}

export function Preview({ state, closet, item, src, verdict, stopped }: Props) {
  const [passed, setPassed] = useState(false)
  // Only the rail has a minimum duration. The answer and actions are live right away.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPassed(true)
      return
    }
    const timer = setTimeout(() => setPassed(true), 900)
    return () => clearTimeout(timer)
  }, [])

  if (item && verdict && (passed || !closet.length || stopped)) {
    return <Outfits key={item.id + item.category} state={state} item={item} verdict={verdict} />
  }
  return <div className="buy-check">
    <div className="buy-candidate">
      {!stopped && !verdict && <Hanger />}
      <img src={src} alt={item?.name ?? 'Your item'} />
    </div>
    {!stopped && closet.length > 0 &&
      <Rail items={closet.slice(0, 6).map(i => <ItemTile key={i.id} item={i} />)} />}
  </div>
}

function Outfits({ state, item, verdict }: Pick<Props, 'state'> & { item: Item; verdict: Verdict }) {
  const [index, setIndex] = useState(0)
  const { outfits } = verdict
  function stage(worn: string[], i: number) {
    const preload = [...(outfits[i + 1]?.itemIds ?? []), ...(outfits[i - 1]?.itemIds ?? [])]
    return <Stage key={i} photo={state.photo} items={state.items} worn={worn} preload={preload} className="buy-stage" />
  }
  return outfits.length < 2 ? stage(outfits[0]?.itemIds ?? [item.id], 0) :
    <SwipeDeck index={index} onChange={setIndex}>
      {outfits.map(({ itemIds }, i) => stage(itemIds, i))}
    </SwipeDeck>
}
