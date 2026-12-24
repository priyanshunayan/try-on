import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Router } from 'wouter'
import type { Item, Suggestion, Verdict } from '../../kit/index.ts'
import { Reasons } from './Reasons.tsx'
import { categoryChange, comparisonCloset, comparisons, outfitReason, similarReason } from './verdict.ts'

const candidate: Item = {
  id: 'new', category: 'jacket', name: 'Green jacket', colours: ['green'], pattern: 'plain',
  formality: 2, warmth: 3, inWash: false, list: 'checking', createdAt: 1, photoUrl: '/new.jpg',
  reading: 'ready', layer: { status: 'working' },
}

function owned(id: string): Item {
  return { ...candidate, id, list: 'closet', name: id, photoUrl: '/' + id + '.jpg' }
}

function outfit(...ids: string[]): Suggestion {
  return { itemIds: [candidate.id, ...ids], occasion: 'work', reason: '' }
}

const skip: Verdict = { buy: false, outfits: [outfit('shirt')], similarIds: ['blue', 'grey'] }
const buy: Verdict = { buy: true, outfits: [outfit('shirt', 'jeans'), outfit('shirt', 'skirt')], similarIds: [] }

it('withholds a skip until three owned items have been read, without waiting for layers', () => {
  const items: Item[] = [candidate, owned('blue'), owned('shirt'), { ...owned('grey'), reading: 'waiting' },
    { ...owned('yellow'), list: 'wishlist' }, { ...owned('red'), reading: 'failed' }]
  const small = comparisonCloset(items)
  const content = renderToStaticMarkup(<Router ssrPath="/buy">
    <Reasons item={candidate} verdict={skip} {...small} />
  </Router>)
  expect(content).toContain('Swish needs a few clothes')
  expect(content).toContain('href="/start/clothes"')
  expect(content).not.toContain('skip it')
  expect(comparisonCloset([...items, owned('grey')]).small).toBe(false)
})

it('keeps the original closet after saving and shows each match once in best-outfit order', () => {
  const { closet } = comparisonCloset(['skirt', 'jeans', 'new', 'shirt', 'grey', 'blue'].map(owned), 'new')
  expect(comparisons(closet, buy).matches.map(i => i.id)).toEqual(['shirt', 'jeans', 'skirt'])
  expect(comparisons(closet, skip).similar.map(i => i.id)).toEqual(['blue', 'grey'])
})

it('leads with the reason for the verdict and shows both groups of pictures', () => {
  const closet = ['shirt', 'blue', 'grey', 'jeans', 'skirt'].map(owned)
  function render(verdict: Verdict) {
    return renderToStaticMarkup(<Reasons item={candidate} closet={closet} verdict={verdict} small={false} />)
  }
  const no = render(skip)
  expect(no).toMatch(/skip it.*You have 2 similar jackets.*blue.jpg.*grey.jpg.*just 1 new outfit.*shirt.jpg/s)
  expect(render(buy)).toMatch(/buy it.*Goes with 2 outfits.*shirt.jpg.*nothing similar/s)
})

it('handles no outfits, a single outfit and more than one for either verdict', () => {
  expect(outfitReason({ ...skip, outfits: [] })).toBe('We found no new outfits with it')
  expect(outfitReason({ ...skip, buy: true })).toBe('Goes with 1 outfit from your closet')
  expect(outfitReason({ ...buy, buy: false })).toBe('We found 2 new outfits with it')
})

it('counts individual clothes and pairs correctly', () => {
  expect(similarReason('jacket', 1)).toBe('You have 1 similar jacket in your closet')
  expect(similarReason('dress', 2)).toContain('2 similar dresses')
  expect(similarReason('shoes', 1)).toContain('1 similar pair of shoes')
  expect(similarReason('bottom', 2)).toContain('2 similar pairs of bottoms')
})

it('removes the wrong category from the name when correcting it', () => {
  expect(categoryChange(candidate, 'dress')).toEqual({ category: 'dress', name: 'Green dress' })
})
