import { ApiProblem, type Category, type Item, type Verdict } from '../../kit/index.ts'

export const limitMessage = 'We’ve reached today’s limit. Please try again tomorrow.'

export function message(error: unknown) {
  return error instanceof ApiProblem ? error.message : 'Something went wrong. Try again.'
}

export function comparisonCloset(items: Item[], candidateId?: string) {
  const closet = items.filter(i => i.list === 'closet' && i.reading === 'ready' && i.id !== candidateId)
  return { closet, small: closet.length < 3 }
}

export const labels = {
  top: 'Top', bottom: 'Bottoms', dress: 'Dress', shoes: 'Shoes', jacket: 'Jacket', bag: 'Bag', accessory: 'Accessory',
}

export function categoryQuestion(category: Category) {
  const name = labels[category].toLowerCase()
  return category === 'shoes' || category === 'bottom' ? `Not ${name}?` : `Not ${category === 'accessory' ? 'an' : 'a'} ${name}?`
}

export function categoryChange(item: Item, category: Category) {
  // A category edit alone leaves the guessed name (for example, "Green jacket") in place.
  const colour = item.colours[0]
  const label = labels[category]
  const name = colour ? colour.charAt(0).toUpperCase() + colour.slice(1) + ' ' + label.toLowerCase() : label
  return { category, name }
}

export function similarReason(category: Category, count: number) {
  if (!count) return 'We found nothing similar in your closet'
  if (category === 'shoes' || (category === 'bottom' && count === 1)) {
    return `You have ${count} similar ${count === 1 ? 'pair' : 'pairs'} of ${labels[category].toLowerCase()} in your closet`
  }
  const plural = category === 'dress' ? 'dresses' : category === 'accessory' ? 'accessories' : category + 's'
  return `You have ${count} similar ${count === 1 ? category : plural} in your closet`
}

export function outfitReason({ buy, outfits }: Verdict) {
  const count = outfits.length
  if (!count) return 'We found no new outfits with it'
  if (buy) return `Goes with ${count} ${count === 1 ? 'outfit' : 'outfits'} from your closet`
  return count === 1 ? 'We found just 1 new outfit with it' : `We found ${count} new outfits with it`
}

export function comparisons(closet: Item[], verdict: Verdict) {
  const byId = new Map(closet.map(item => [item.id, item]))
  function pictures(ids: string[]) {
    return Array.from(new Set(ids), id => byId.get(id)).filter(item => item !== undefined)
  }
  return {
    matches: pictures(verdict.outfits.flatMap(outfit => outfit.itemIds)),
    similar: pictures(verdict.similarIds),
  }
}
