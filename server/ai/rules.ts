import type { Category, Suggestion, Verdict } from '../../shared/types.ts'
import type { StylistItem, SuggestInput } from '../contracts.ts'
import { mainColour } from './colours.ts'
import { reason } from './reason.ts'

const target = { weekend: 1, everyday: 2, work: 4, evening: 5 }
const closestOccasion = { 1: 'weekend', 2: 'everyday', 3: 'everyday', 4: 'work', 5: 'evening' } as const

type Choice = StylistItem & { colour: ReturnType<typeof mainColour>; distance: number }
type Candidate = { clothes: Choice[]; score: number }

// A coat is meant to be warmer than what is under it, and a bag has no warmth.
function warmthGap(a: Choice, b: Choice) {
  if (a.category === 'bag' || b.category === 'bag') return 0
  const gap = Math.abs(a.warmth - b.warmth)
  return a.category === 'jacket' || b.category === 'jacket' ? Math.max(0, gap - 2) : gap
}

function mismatch(a: Choice, b: Choice) {
  const bright = !a.colour.neutral && !b.colour.neutral && a.colour.family !== b.colour.family
  const busy = a.pattern !== 'plain' && b.pattern !== 'plain' && a.pattern !== b.pattern
  return Math.abs(a.formality - b.formality) + warmthGap(a, b)
    + (bright ? 2 : 0) + (busy ? 5 : 0)
}

function add(outfit: Candidate, item?: Choice): Candidate {
  if (!item) return outfit
  let clash = 0
  for (const other of outfit.clothes) clash = Math.max(clash, mismatch(other, item))
  if (!item.colour.neutral) {
    const accents = outfit.clothes.filter(c => !c.colour.neutral)
    const families = new Set(accents.map(c => c.colour.family))
    if (families.size >= 2 && !families.has(item.colour.family)) clash += 3
  }
  return { clothes: [...outfit.clothes, item], score: outfit.score + 3 - item.distance - clash }
}

function worksTogether(clothes: Choice[]) {
  if (clothes.length < 2) return false
  let total = 0
  for (const [i, a] of clothes.entries()) {
    for (let j = 0; j < i; j++) {
      const b = clothes[j]!
      const gap = mismatch(a, b)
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
    ...item, colour: mainColour(item.colours), distance: Math.abs(item.formality - target[occasion]),
  }))
  const required = choices.find(item => item.id === mustInclude)
  if (mustInclude !== undefined && !required) return []
  const excluded = new Set(avoid?.map(key))
  const seenIds = new Set(avoid?.flat())

  function pool(category: Category, limit: number) {
    if (required?.category === category) return [required]
    const cost = (item: Choice) => item.distance + (required ? mismatch(item, required) : 0)
    return choices.filter(c => c.category === category)
      .sort((a, b) => Number(seenIds.has(a.id)) - Number(seenIds.has(b.id))
        || cost(a) - cost(b) || a.id.localeCompare(b.id))
      .slice(0, mode === 'remaining' ? excluded.size + 1 : limit)
  }

  function extras(category: Category) {
    const options = pool(category, mode === 'judge' && category === 'jacket' ? 12 : 5)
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
        yield { clothes: [top, bottom], score: -top.distance - bottom.distance - mismatch(top, bottom) }
      }
    }
  }

  function suggestion({ clothes }: Candidate) {
    return { itemIds: clothes.map(c => c.id), occasion, reason: reason(clothes, occasion, mustInclude) }
  }

  const jackets = extras('jacket')
  const shoes = extras('shoes')
  const bags = extras('bag')
  const results: Candidate[] = []
  const repeats: Candidate[] = []
  for (const base of bases()) {
    // Suggestions change the base. A different jacket also counts towards a buy verdict.
    let best: Candidate | undefined
    for (const jacket of jackets) {
      const layered = add(base, jacket)
      for (const shoe of shoes) {
        const withShoes = add(layered, shoe)
        for (const bag of bags) {
          const outfit = add(withShoes, bag)
          if (best && best.score >= outfit.score) continue
          if (mode === 'judge' && !worksTogether(outfit.clothes)) continue
          if (excluded.size && excluded.has(key(outfit.clothes.map(c => c.id)))) continue
          if (mode === 'remaining') return [suggestion(outfit)]
          best = outfit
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
  return shortlist.sort((a, b) => b.score - a.score).slice(0, 12).map(suggestion)
}

export function candidates(input: SuggestInput) {
  const options = ranked(input, 'suggest')
  // If the cap hid the only unused outfits, at most avoid.length + 1 tries find one.
  if (options.length || !input.avoid?.length) return options
  const remaining = ranked(input, 'remaining')
  return remaining.length ? remaining : ranked({ ...input, avoid: undefined }, 'suggest')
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
  return { outfits, similarIds, buy: outfits.length >= 3 && similarIds.length < 2 }
}
