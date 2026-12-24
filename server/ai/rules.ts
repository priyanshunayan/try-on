import { distance, mainColour, match, opinion } from '../../shared/style.ts'
import type { Category, Suggestion, Verdict } from '../../shared/types.ts'
import type { StylistItem, SuggestInput } from '../contracts.ts'

export const closestOccasion = { 1: 'weekend', 2: 'everyday', 3: 'everyday', 4: 'work', 5: 'evening' } as const

type Choice = StylistItem & { colour: ReturnType<typeof mainColour>; distance: number }
type Candidate = { clothes: Choice[]; score: number }

function add(outfit: Candidate, item: Choice | undefined, matched: (a: Choice, b: Choice) => ReturnType<typeof match>): Candidate {
  if (!item) return outfit
  let clash = 0
  let flair = 0
  for (const other of outfit.clothes) {
    const pair = matched(other, item)
    clash = Math.max(clash, pair.clash)
    flair = Math.max(flair, pair.flair)
  }
  if (!item.colour.neutral) {
    const accents = outfit.clothes.filter(c => !c.colour.neutral)
    const families = new Set(accents.map(c => c.colour.family))
    if (families.size >= 2 && !families.has(item.colour.family)) clash += 3
  }
  return { clothes: [...outfit.clothes, item], score: outfit.score + 3 - item.distance - clash + flair / 2 }
}

/** Best first, without the same trousers coming back every time. */
function varied(outfits: Candidate[], limit: number) {
  const left = outfits.toSorted((a, b) => b.score - a.score)
  const worn = new Map<Choice, number>()
  const result: Candidate[] = []
  while (left.length && result.length < limit) {
    const cost = ({ clothes, score }: Candidate) => score - 2 * clothes.reduce((n, c) => n + (worn.get(c) ?? 0), 0)
    let best = 0
    for (let i = 1; i < left.length; i++) if (cost(left[i]!) > cost(left[best]!)) best = i
    const [next] = left.splice(best, 1)
    result.push(next!)
    for (const c of next!.clothes) if (['top', 'bottom', 'dress'].includes(c.category)) worn.set(c, (worn.get(c) ?? 0) + 1)
  }
  return result
}

function worksTogether(clothes: Choice[]) {
  if (clothes.length < 2) return false
  let total = 0
  for (const [i, a] of clothes.entries()) {
    for (let j = 0; j < i; j++) {
      const b = clothes[j]!
      const gap = match(a, b).clash
      total += gap
      // A strong clash rules out a pair. Several milder clashes can rule out the outfit.
      if (Math.abs(a.formality - b.formality) > 2 || gap > 3 || total > 6) return false
    }
  }
  return true
}

function key(ids: string[]) {
  return JSON.stringify([...ids].sort())
}

function ranked({ items, occasion, mustInclude, avoid }: SuggestInput, mode: 'suggest' | 'judge' | 'remaining'): Suggestion[] {
  const choices = items.map(item => ({
    ...item, colour: mainColour(item.colours), distance: distance(item, occasion),
  }))
  const required = choices.find(item => item.id === mustInclude)
  if (mustInclude !== undefined && !required) return []
  const known = new Map<Choice, Map<Choice, ReturnType<typeof match>>>()
  function matched(a: Choice, b: Choice) {
    const pairs = known.get(a) ?? new Map<Choice, ReturnType<typeof match>>()
    known.set(a, pairs)
    const pair = pairs.get(b) ?? match(a, b)
    pairs.set(b, pair)
    return pair
  }
  const excluded = new Set(avoid?.map(key))
  const seenIds = new Set(avoid?.flat())

  function pool(category: Category, limit: number) {
    if (required?.category === category) return [required]
    const cost = (item: Choice) => item.distance + (required ? matched(item, required).clash : 0)
    return choices.filter(c => c.category === category)
      .sort((a, b) => Number(seenIds.has(a.id)) - Number(seenIds.has(b.id))
        || cost(a) - cost(b) || a.id.localeCompare(b.id))
      .slice(0, mode === 'remaining' ? excluded.size + 1 : limit)
  }

  function extras(category: Category) {
    const options = pool(category, mode === 'judge' && category === 'jacket' ? 12 : category === 'bag' || category === 'accessory' ? 3 : 5)
    return required?.category === category ? options : [undefined, ...options]
  }

  function* bases(): Generator<Candidate> {
    if (required?.category !== 'top' && required?.category !== 'bottom') {
      for (const dress of pool('dress', 12)) yield { clothes: [dress], score: -2 * dress.distance }
    }
    if (required?.category === 'dress') return
    const bottoms = pool('bottom', 12)
    for (const top of pool('top', 12)) {
      for (const bottom of bottoms) {
        const { clash, flair } = matched(top, bottom)
        yield { clothes: [top, bottom], score: flair - clash - top.distance - bottom.distance }
      }
    }
  }

  function suggestion({ clothes }: Candidate) {
    return { itemIds: clothes.map(c => c.id), occasion, reason: opinion(clothes, occasion, required) }
  }

  const jackets = extras('jacket')
  const shoes = extras('shoes')
  const bags = extras('bag')
  const accessories = extras('accessory')
  const results: Candidate[] = []
  const repeats: Candidate[] = []
  for (const base of bases()) {
    // Suggestions change the base. A different jacket also counts towards a buy verdict.
    let best: Candidate | undefined
    for (const jacket of jackets) {
      const layered = add(base, jacket, matched)
      for (const shoe of shoes) {
        const withShoes = add(layered, shoe, matched)
        for (const bag of bags) {
          const withBag = add(withShoes, bag, matched)
          for (const accessory of accessories) {
            const outfit = add(withBag, accessory, matched)
            if (best && best.score >= outfit.score) continue
            if (mode === 'judge' && !worksTogether(outfit.clothes)) continue
            if (excluded.size && excluded.has(key(outfit.clothes.map(c => c.id)))) continue
            if (mode === 'remaining') return [suggestion(outfit)]
            best = outfit
          }
        }
      }
      if (mode === 'judge' && best) {
        results.push(best)
        best = undefined
      }
    }
    if (best) {
      const repeated = avoid?.some(ids => base.clothes.every(item => ids.includes(item.id)))
      if (repeated) repeats.push(best)
      else results.push(best)
    }
  }
  const shortlist = results.length ? results : repeats
  // Once there are enough good outfits, a stylist doesn't show the weak ones.
  const good = shortlist.filter(({ clothes }) => clothes.every((a, i) => clothes.slice(i + 1).every(b => {
    const { muddy, bright, busy } = matched(a, b)
    return !muddy && !bright && !busy
  })))
  return varied(mode === 'suggest' && good.length > 3 ? good : shortlist, 12).map(suggestion)
}

export function candidates(input: SuggestInput) {
  const options = ranked(input, 'suggest')
  // If the cap hid the only unused outfits, at most avoid.length + 1 tries find one.
  if (options.length || !input.avoid?.length) return options
  const remaining = ranked(input, 'remaining')
  return remaining.length ? remaining : ranked({ ...input, avoid: undefined }, 'suggest')
}

// What an item has to go with. A closet with two pairs of trousers can't give a new top three outfits.
function partners({ category }: StylistItem, owned: StylistItem[]) {
  const count = (kind: Category) => owned.filter(item => item.category === kind).length
  if (category === 'top') return count('bottom')
  if (category === 'bottom') return count('top')
  if (category === 'dress') return 1
  return count('top') * count('bottom') + count('dress')
}

export function judge(candidate: StylistItem, closet: StylistItem[]): Verdict {
  const owned = closet.filter(item => item.id !== candidate.id)
  const family = mainColour(candidate.colours).family
  const similarIds = owned.filter(item => item.category === candidate.category
    && mainColour(item.colours).family === family && item.pattern === candidate.pattern
    && Math.abs(item.formality - candidate.formality) <= 2).map(item => item.id)
  const outfits = ranked({
    items: [...owned, candidate], occasion: closestOccasion[candidate.formality], mustInclude: candidate.id, count: 12,
  }, 'judge')
  const enough = outfits.length >= Math.max(1, Math.min(3, partners(candidate, owned)))
  const buy = enough && similarIds.length < 2
  const reason = !outfits.length ? 'Nothing in your closet goes with it.'
    : similarIds.length > 1 ? `You already have ${similarIds.length} like it.`
    : !enough ? 'It goes with too few of your clothes.'
    : similarIds.length ? 'It goes with a lot of what you own.'
    : 'It goes with what you own, and you have nothing like it.'
  return { outfits, similarIds, buy, reason }
}
