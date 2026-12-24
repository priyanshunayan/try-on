import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
import type { Category, ItemTags, Suggestion } from '../shared/types.ts'
import type { Stylist, SuggestInput, TryOn } from './contracts.ts'

const examples: [Category, string, string, string][] = [
  ['top', 'Striped T-shirt', 'navy', '#263977'],
  ['bottom', 'Cream jeans', 'cream', '#eee5d7'],
  ['jacket', 'Green jacket', 'green', '#30846c'],
  ['shoes', 'White trainers', 'white', '#ffffff'],
  ['dress', 'Red dress', 'red', '#d04b47'],
  ['bag', 'Brown bag', 'brown', '#8c5736'],
  ['accessory', 'Black sunglasses', 'black', '#171820'],
  ['top', 'Pink shirt', 'pink', '#fa99ab'],
  ['bottom', 'Blue jeans', 'blue', '#547cb2'],
  ['jacket', 'Black jacket', 'black', '#171820'],
]

function suggest({ items, mustInclude, occasion, count, avoid }: SuggestInput) {
  const result: Suggestion[] = []
  const seen = new Set<string>()
  const fixed = items.find(i => i.id === mustInclude)
  if (mustInclude && !fixed) return []
  for (const first of items) {
    const chosen = new Map<Category, string>()
    for (const item of [fixed, first, ...items]) {
      if (!item || chosen.has(item.category)) continue
      if (item.category === 'dress' && (chosen.has('top') || chosen.has('bottom'))) continue
      if (chosen.has('dress') && (item.category === 'top' || item.category === 'bottom')) continue
      chosen.set(item.category, item.id)
    }
    const itemIds = [...chosen.values()]
    const key = itemIds.toSorted().join(',')
    if (seen.has(key)) continue
    seen.add(key)
    result.push({ itemIds, occasion, reason: 'These colours go well together.' })
  }
  const repeated = (s: Suggestion) => Number(avoid?.some(ids => ids.length === s.itemIds.length && ids.every(id => s.itemIds.includes(id))) ?? false)
  return result.sort((a, b) => repeated(a) - repeated(b)).slice(0, count)
}

export function createFakeStylist(): Stylist {
  let next = 0
  return {
    async readItems() {
      const [category, name, colour] = examples[next++ % examples.length]!
      await delay(160)
      const tags: ItemTags = {
        name, category, colours: [colour], pattern: name.startsWith('Striped') ? 'striped' : 'plain',
        formality: 2, warmth: category === 'jacket' ? 4 : 2,
      }
      return [{ tags, studio: true, turn: 0, box: [0, 0, 1000, 1000] }]
    },
    async suggest(input) {
      await delay(120)
      return suggest(input)
    },
    async opinion() { return 'These colours go well together.' },
    async judge(candidate, closet) {
      const similarIds = closet.filter(i => i.category === candidate.category).map(i => i.id)
      const outfits = suggest({ items: [candidate, ...closet], mustInclude: candidate.id,
        occasion: 'everyday', count: closet.length }).filter(o => o.itemIds.length > 1)
      const buy = outfits.length > similarIds.length
      return { buy, reason: buy ? 'It goes with a lot of what you own.' : 'You already have one like it.', outfits, similarIds }
    },
  }
}

const shapes = {
  top: 'M451 320 Q510 408 573 320 L689 360 742 536 643 563 620 496 634 767 390 767 404 496 381 563 282 536 335 360Z',
  bottom: 'M388 730 H636 L656 1343 H526 L512 904 498 1343 H368Z',
  shoes: 'M370 1332 H496 V1430 H298 Q278 1382 370 1367Z M528 1332 H654 V1367 Q746 1382 726 1430 H528Z',
  dress: 'M451 320 Q510 408 573 320 L689 360 742 536 643 563 620 496 613 681 742 1180 H282 L411 681 404 496 381 563 282 536 335 360Z',
  jacket: 'M449 301 L484 804 H346 L368 557 312 814 237 798 314 359Z M575 301 L540 804 H678 L656 557 712 814 787 798 710 359Z',
  bag: '',
  accessory: '',
}
const person = `<g fill="#d6a17e"><path d="M462 237H562V320L665 360 784 818Q766 899 721 840L611 476
  644 772 639 1395H542L512 849 482 1395H385L380 772 413 476 303 840Q258 899 240 818L359 360 462 320Z"/>
  <ellipse cx="512" cy="179" rx="98" ry="123"/><path fill="#312723" d="M414 181Q385 30 518 48Q642 47 610 184L547 110Q486 161 414 181Z"/>
  <path fill="none" d="M472 187h8m64 0h8m-63 48q23 18 46 0"/></g>`

function draw(content: string) {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536">
    <g stroke="#222335" stroke-linejoin="round" stroke-linecap="round" stroke-width="8">${content}</g></svg>`))
}

function garment(category: Category, fill: string, stripes = false) {
  const pattern = stripes ? '<path stroke="white" stroke-width="20" d="M413 450H611M413 510H611M413 570H611M413 630H611M413 690H611"/>' : ''
  return draw(`<path fill="${fill}" d="${shapes[category]}"/>${pattern}`).webp().toBuffer()
}

export function createFakeTryOn(): TryOn {
  return {
    async prepareBase() {
      await delay(240)
      const [base, reference, top, bottom, shoes] = await Promise.all([
        draw(person).webp().toBuffer(), draw(person).png().toBuffer(),
        garment('top', '#f6f5f2'), garment('bottom', '#888da0'), garment('shoes', '#333341'),
      ])
      return { base, reference, defaults: { top, bottom, shoes }, meta: {} }
    },
    async prepareLayer({ item }) {
      await delay(160)
      const fill = examples.find(e => e[1] === item.name)?.[3] ?? '#4179ed'
      const layer = await garment(item.category, fill, item.name.startsWith('Striped'))
      return { layer }
    },
    // Good enough for shop photos on a plain light background.
    async cutOut(photo) {
      const { data, info } = await sharp(photo).resize(600, 600, { fit: 'inside' }).removeAlpha().ensureAlpha()
        .raw().toBuffer({ resolveWithObject: true })
      for (let i = 0; i < data.length; i += 4) {
        const difference = Math.max(...[0, 1, 2].map(c => Math.abs(data[i + c]! - data[c]!)))
        data[i + 3] = Math.min(255, Math.max(0, difference - 8) * 16)
      }
      return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim().webp().toBuffer()
    },
    async iron() { return undefined },
  }
}
