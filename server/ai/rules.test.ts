import { describe, expect, it } from 'vitest'
import { CATEGORIES, type Category } from '../../shared/types.ts'
import type { StylistItem, SuggestInput } from '../contracts.ts'
import { candidates, judge } from './rules.ts'

function item(id: string, category: Category, tags: Partial<StylistItem> = {}): StylistItem {
  return { id, name: 'Blue shirt', category, colours: ['blue'], pattern: 'plain', formality: 2, warmth: 3, ...tags }
}

const top = item('top', 'top')
const bottom = item('bottom', 'bottom')
const dress = item('dress', 'dress')
const jacket = item('jacket', 'jacket')
const bag = item('bag', 'bag')
const shoes = item('shoes', 'shoes')

function outfits(items: StylistItem[], input: Partial<SuggestInput> = {}) {
  return candidates({ items, occasion: 'everyday', count: 12, ...input }).map(o => o.itemIds)
}

describe('outfit rules', () => {
  it('needs a dress or both a top and a bottom', () => {
    expect(outfits([])).toEqual([])
    expect(outfits([top, bag, jacket, shoes])).toEqual([])
    expect(outfits([bottom, jacket])).toEqual([])
    expect(outfits([dress, item('second', 'dress')])).toEqual([['dress'], ['second']])
  })

  it('changes the base even when many accessories and jackets are available', () => {
    const items = [top, bottom, dress, shoes, jacket, bag, item('boots', 'shoes'), item('coat', 'jacket')]
    const ids = outfits(items)
    expect(ids).toHaveLength(2)
    expect(ids).toContainEqual(['dress', 'coat', 'boots', 'bag'])
    expect(ids).toContainEqual(['top', 'bottom', 'coat', 'boots', 'bag'])
    expect(outfits(items.reverse())).toEqual(ids)
  })

  it.each(CATEGORIES)('keeps a required %s even below the category cap', category => {
    const required = item('last', category, { formality: 5, warmth: 5 })
    const others = Array.from({ length: 20 }, (_, i) => item(String(i), category))
    const sets = outfits([...others, top, bottom, dress, jacket, bag, shoes, required], { mustInclude: 'last' })
    expect(sets.length).toBeGreaterThan(0)
    for (const ids of sets) expect(ids).toContain('last')
  })

  it('respects unordered avoid sets and never substitutes for a missing required item', () => {
    const items = [top, bottom, bag]
    expect(outfits(items, { mustInclude: 'missing' })).toEqual([])
    expect(outfits(items, { avoid: [['bag', 'bottom', 'top']] })).toEqual([['top', 'bottom']])
    expect(outfits(items, { mustInclude: 'bag', avoid: [['bag', 'bottom', 'top']] }))
      .toEqual([['top', 'bottom', 'bag']])
  })

  it('still finds an outfit when all the first choices are excluded', () => {
    const items = Array.from({ length: 13 }, (_, i) => item('d' + i, 'dress'))
    const avoid = [...outfits(items), ['d9', 'bag']]
    expect(outfits(items, { avoid })).toHaveLength(1)
  })

  it('uses a fresh base before repeating one with different accessories', () => {
    const items = [top, bottom, dress, bag, shoes]
    expect(outfits(items, { avoid: [['top', 'bottom', 'shoes']] })).toEqual([['dress', 'shoes', 'bag']])
  })

  it('leaves out an optional third strong colour', () => {
    const red = item('red', 'bottom', { colours: ['red'] })
    const yellow = item('yellow', 'bag', { colours: ['yellow'] })
    expect(outfits([top, red, yellow])).toEqual([['top', 'red']])
  })

  it('names clothes and agrees with singular and plural subjects', () => {
    const yellow = item('j', 'jacket', { name: 'Yellow jacket', colours: ['yellow'] })
    const jeans = item('b', 'bottom', { name: 'Cream jeans', colours: ['cream'] })
    const shirt = item('s', 'top', { name: 'White shirt', colours: ['white'] })
    const reason = (items: StylistItem[]) => candidates({
      items, occasion: 'everyday', count: 1, mustInclude: yellow.id,
    })[0]?.reason
    const vest = item('v', 'top', { name: 'Yellow vest', colours: ['yellow'] })
    expect(reason([vest, jeans, yellow])).toBe('The cream jeans make the yellow jacket stand out.')
    expect(reason([shirt, jeans, yellow])).toBe('The white shirt makes the yellow jacket stand out.')
  })

  it('prefers neutral colours, compatible patterns and similar warmth and formality', () => {
    const bright = item('bright', 'bottom', { colours: ['red'] })
    const striped = item('striped', 'top', { pattern: 'striped' })
    const busy = item('busy', 'bottom', { pattern: 'checked' })
    const cold = item('cold', 'bottom', { warmth: 5 })
    const formal = item('formal', 'bottom', { formality: 5 })
    const plain = item('white', 'bottom', { colours: ['white'] })
    expect(outfits([striped, bright, busy, cold, formal, plain])[0]).toEqual(['striped', 'white'])
  })

  it('ranks the same closet differently for work and the weekend', () => {
    const items = [item('casual', 'dress', { formality: 1 }), item('formal', 'dress', { formality: 4 })]
    expect(outfits(items, { occasion: 'work' })[0]).toEqual(['formal'])
    expect(outfits(items, { occasion: 'weekend' })[0]).toEqual(['casual'])
  })

  it('builds suggestions and a verdict for 300 items in under 200 ms', () => {
    const items = Array.from({ length: 300 }, (_, i) => item(String(i), CATEGORIES[i % CATEGORIES.length]!))
    const start = performance.now()
    const sets = outfits(items)
    const verdict = judge(bag, items)
    const elapsed = performance.now() - start
    expect(sets).toHaveLength(12)
    expect(verdict.outfits).toHaveLength(12)
    expect(verdict.outfits.every(o => o.itemIds.includes('bag'))).toBe(true)
    expect(elapsed).toBeLessThan(200)
  })
})

describe('taste', () => {
  const pants = (colour: string, tags = {}) => item(colour, 'bottom', { name: colour + ' trousers', colours: [colour], ...tags })
  const navy = item('navy', 'top', { name: 'Navy shirt', colours: ['navy'] })

  it('puts navy with tan or cream ahead of black, whatever the ids are', () => {
    for (const [tan, black] of [['a', 'z'], ['z', 'a']] as const) {
      const items = [navy, { ...pants('tan'), id: tan }, { ...pants('black'), id: black }]
      expect(outfits(items).map(ids => ids[1])).toEqual([tan, black])
    }
  })

  it('says why, and is honest when only a weak outfit is possible', () => {
    const say = (bottom: StylistItem) => candidates({ items: [navy, bottom], occasion: 'everyday', count: 1 })[0]!.reason
    expect(say(pants('cream'))).toBe('The cream trousers brighten up the navy shirt.')
    expect(say(pants('black'))).toBe('The navy shirt and black trousers are almost the same dark shade. Try one of them lighter.')
  })

  it('stops showing weak outfits once there are enough good ones', () => {
    const shirts = ['white', 'grey', 'pink', 'light blue'].map(c => item(c, 'top', { colours: [c] }))
    expect(outfits([navy, ...shirts, pants('black')]).flat()).not.toContain('navy')
    expect(outfits([navy, shirts[0]!, pants('black')]).flat()).toContain('navy')
  })

  it('pairs loose with slim before loose with loose', () => {
    const items = [{ ...navy, fit: 'loose' as const }, pants('tan', { fit: 'loose' }), { ...pants('tan', { fit: 'slim' }), id: 'slim' }]
    expect(outfits(items)[0]).toEqual(['navy', 'slim'])
  })

  it('changes the trousers between outfits when it can', () => {
    const tops = ['navy', 'white', 'grey'].map(c => item(c, 'top', { colours: [c] }))
    const first = outfits([...tops, pants('tan'), pants('denim')])
    expect(first[0]![1]).not.toBe(first[1]![1])
    expect(first[0]![0]).not.toBe(first[1]![0])
  })

  it('adds one accessory and matches the bag to the shoes', () => {
    const items = [navy, pants('cream'), item('brown shoes', 'shoes', { colours: ['brown'] }),
      item('black bag', 'bag', { colours: ['black'] }), item('tan bag', 'bag', { colours: ['tan'] }),
      item('sunglasses', 'accessory', { colours: ['black'] }), item('hat', 'accessory', { formality: 5, colours: ['red'] })]
    expect(outfits(items)[0]).toEqual(['navy', 'cream', 'brown shoes', 'tan bag', 'sunglasses'])
  })
})

describe('buy verdict', () => {
  it('rejects a formal patterned jacket with gym clothes', () => {
    const formal = item('blazer', 'jacket', { formality: 5, colours: ['burgundy'], pattern: 'patterned' })
    const gym = ['a', 'b', 'c'].map(id => item(id, 'top', { formality: 1, warmth: 1 }))
    gym.push(item('shorts', 'bottom', { formality: 1, warmth: 1 }))
    expect(judge(formal, gym)).toEqual({ buy: false, reason: 'Nothing in your closet goes with it.', outfits: [], similarIds: [] })
  })

  it('counts compatible shirts and jeans with a navy jacket at its closest occasion', () => {
    const navy = item('navy', 'jacket', { formality: 4, colours: ['navy'] })
    const shirts = ['cream', 'white', 'grey'].map(colour =>
      item(colour, 'top', { name: colour + ' shirt', colours: [colour], formality: 3, warmth: 2 }))
    const jeans = item('jeans', 'bottom', { name: 'Dark jeans', colours: ['denim'] })
    const verdict = judge(navy, [...shirts, jeans])
    expect(verdict.buy).toBe(true)
    expect(verdict.outfits).toHaveLength(3)
    expect(verdict.outfits.every(o => o.occasion === 'work')).toBe(true)
  })

  it('rejects several small clashes even when each pair is within the limit', () => {
    const red = item('red', 'top', { colours: ['red'] })
    const green = item('green', 'bottom', { colours: ['green'], warmth: 4 })
    expect(judge(jacket, [red, green]).outfits).toEqual([])
  })

  it('needs something already owned, even for a dress', () => {
    expect(judge(dress, [])).toEqual({ buy: false, reason: 'Nothing in your closet goes with it.', outfits: [], similarIds: [] })
    expect(judge(dress, [shoes]).outfits).toHaveLength(1)
  })

  it('counts jackets separately but never extra shoes or bags', () => {
    const closet = [bottom, shoes, item('boots', 'shoes'), bag, item('purse', 'bag'), jacket]
    const verdict = judge(top, closet)
    expect(verdict.outfits).toHaveLength(2)
    const withCoat = judge(top, [...closet, item('coat', 'jacket')])
    expect(withCoat.outfits).toHaveLength(3)
    expect(withCoat.outfits.every(o => o.itemIds.includes('top'))).toBe(true)
  })

  it('asks for no more outfits than a small closet can give', () => {
    const navy = item('navy trousers', 'bottom', { colours: ['navy'] })
    const tan = item('tan', 'top', { colours: ['tan'] })
    expect(judge(tan, [navy, item('black', 'bottom', { colours: ['black'] })])).toMatchObject({ buy: true, similarIds: [] })
    const gym = ['a', 'b', 'c'].map(id => item(id, 'bottom', { formality: 5, warmth: 5 }))
    expect(judge({ ...tan, formality: 2, warmth: 2 }, [navy, ...gym])).toMatchObject({ buy: false, reason: 'It goes with too few of your clothes.' })
  })

  it('checks category, colour family and pattern before applying the two-item threshold', () => {
    const closet = [bottom, item('b2', 'bottom'), item('b3', 'bottom'),
      item('striped', 'top', { pattern: 'striped' }), item('red', 'top', { colours: ['red'] }),
      item('navy', 'top', { colours: ['navy'] })]
    expect(judge(top, closet)).toMatchObject({ buy: true, similarIds: ['navy'] })
    expect(judge(top, [...closet, item('sky', 'top', { colours: ['light blue'] })]))
      .toMatchObject({ buy: false, similarIds: ['navy', 'sky'] })
  })
})

it('accepts a winter coat over lighter clothes, and tells a silk blouse from a white T-shirt', () => {
  const closet = [
    item('blouse', 'top', { colours: ['cream'], formality: 4, warmth: 2 }),
    item('shirt', 'top', { colours: ['light blue'], formality: 3, warmth: 2 }),
    item('trousers', 'bottom', { colours: ['navy'], formality: 4 }),
    item('jeans', 'bottom', { colours: ['denim'] }),
  ]
  expect(judge(item('coat', 'jacket', { colours: ['grey'], formality: 4, warmth: 5 }), closet).buy).toBe(true)
  expect(judge(item('tee', 'top', { colours: ['white'], formality: 1, warmth: 1 }), closet).similarIds).toEqual([])
})
