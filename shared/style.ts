import type { ItemTags, Occasion } from './types.ts'

// What Swish thinks goes together. The stylist, the swap tray and "Should I buy this?" all use this.

// From 0, the darkest, to 4, the lightest.
const families: Record<string, Record<string, number>> = {
  black: { black: 0, charcoal: 1 },
  grey: { grey: 2, gray: 2, silver: 3, 'light grey': 3, 'dark grey': 1 },
  white: { white: 4, cream: 4, ivory: 4, 'off-white': 4 },
  brown: { brown: 1, tan: 3, camel: 3, beige: 3, sand: 3, khaki: 3, taupe: 2, chocolate: 0 },
  blue: { blue: 2, navy: 0, denim: 2, 'light blue': 3, 'dark blue': 0, 'sky blue': 3, cobalt: 2 },
  green: { green: 2, olive: 1, sage: 3, mint: 3, teal: 1, emerald: 1, 'dark green': 0 },
  red: { red: 2, burgundy: 0, maroon: 0, wine: 0, rust: 2 },
  pink: { pink: 3, blush: 3, rose: 2, coral: 2, 'hot pink': 2 },
  orange: { orange: 2, peach: 3 },
  yellow: { yellow: 3, mustard: 2, gold: 2 },
  purple: { purple: 1, lilac: 3, lavender: 3, violet: 1 },
}

const shades = new Map(Object.entries(families).flatMap(([family, names]) =>
  Object.entries(names).map(([name, light]) => [name, { family, light }] as const)))
export const colours = [...shades.keys()]
const neutralFamilies = ['black', 'grey', 'white', 'brown']

export function mainColour(names: string[]) {
  const name = names[0]?.trim().toLowerCase() ?? ''
  const { family, light } = shades.get(name) ?? { family: name, light: 2 }
  return { name, family, light, neutral: neutralFamilies.includes(family) || name === 'navy' || name === 'denim' }
}
type Colour = ReturnType<typeof mainColour>

// Pairs a stylist reaches for first.
const favourites: [string[], string[]][] = [
  [['navy', 'dark blue'], ['tan', 'camel', 'beige', 'sand', 'khaki', 'white', 'cream', 'ivory', 'off-white', 'light blue',
    'grey', 'light grey', 'burgundy', 'wine', 'pink', 'blush', 'mustard', 'brown', 'rust']],
  [['olive', 'dark green'], ['white', 'cream', 'ivory', 'off-white', 'tan', 'beige', 'sand', 'black', 'denim', 'navy', 'brown']],
  [['black'], ['white', 'cream', 'ivory', 'off-white', 'grey', 'light grey', 'camel', 'beige', 'tan', 'red']],
  [['denim', 'blue'], ['white', 'cream', 'ivory', 'off-white', 'grey', 'light grey', 'brown', 'tan', 'camel', 'black']],
  [['denim'], ['mustard', 'burgundy', 'red', 'rust', 'pink']],
  [['light blue', 'sky blue'], ['tan', 'beige', 'sand', 'khaki', 'brown', 'grey', 'dark grey', 'charcoal', 'white', 'cream']],
  [['grey', 'charcoal', 'dark grey', 'light grey'], ['white', 'burgundy', 'wine', 'pink', 'blush', 'lilac', 'lavender', 'camel']],
  [['brown', 'chocolate'], ['white', 'cream', 'ivory', 'beige', 'pink', 'rust']],
]

export type Styled = Omit<ItemTags, 'name'> & { name?: string }

const carried = (item: Styled) => item.category === 'bag' || item.category === 'accessory'
const cloth = (item: Styled) => !carried(item) && item.category !== 'shoes'

function isFavourite(a: Colour, b: Colour) {
  return favourites.some(([left, right]) =>
    (left.includes(a.name) && right.includes(b.name)) || (left.includes(b.name) && right.includes(a.name)))
}

function warmthGap(a: Styled, b: Styled) {
  if (carried(a) || carried(b)) return 0
  const gap = Math.abs(a.warmth - b.warmth)
  // A coat is meant to be warmer than what is under it.
  return a.category === 'jacket' || b.category === 'jacket' ? Math.max(0, gap - 2) : gap
}

/** How two items go together. `clash` counts against them, `flair` speaks for them. */
export function match(a: Styled, b: Styled) {
  const one = mainColour(a.colours), two = mainColour(b.colours)
  const clothes = cloth(a) && cloth(b)
  // Navy with black, or brown with black: too close to tell apart, but not the same.
  const muddy = clothes && one.name !== two.name && one.light < 2 && two.light < 2 && !isFavourite(one, two)
  const bright = !one.neutral && !two.neutral && one.family !== two.family && !isFavourite(one, two)
  const busy = a.pattern !== 'plain' && b.pattern !== 'plain' && a.pattern !== b.pattern
  const baggy = clothes && a.fit === 'loose' && b.fit === 'loose'
  const favourite = isFavourite(one, two)
  const contrast = clothes && Math.abs(one.light - two.light) >= 2
  const balanced = clothes && !!a.fit && !!b.fit && (a.fit === 'loose') !== (b.fit === 'loose')
  const leather = [a.category, b.category].toSorted().join() === 'bag,shoes'
  const pair = leather && one.family === two.family
  return {
    clash: Math.abs(a.formality - b.formality) + warmthGap(a, b)
      + (bright ? 2 : 0) + (muddy ? 2 : 0) + (busy ? 5 : 0) + (baggy ? 1 : 0),
    flair: (favourite ? 2 : 0) + (contrast ? 2 : 0) + (balanced ? 1 : 0) + (pair ? 3 : 0)
      + (clothes && one.name === two.name && one.neutral ? 1 : 0),
    muddy, bright, busy, favourite, contrast, pair,
  }
}

const target = { weekend: 1, everyday: 2, work: 4, evening: 5 }
const setting = { weekend: 'the weekend', everyday: 'a day out', work: 'work', evening: 'an evening out' }

/** How far an item is from the right level of dressing up. */
export const distance = (item: Styled, occasion: Occasion) => Math.abs(item.formality - target[occasion])

function inSentence({ name = '' }: Styled) {
  return name.replace(/[.!?\s]+/g, ' ').trim().replace(/^\p{Lu}(?=\p{Ll})/u, letter => letter.toLowerCase())
}

const verb = (name: string, one: string, many: string) => /(?<!s)s$/i.test(name) ? many : one

/** One honest sentence or two about an outfit. It says so when the colours don't work. */
export function opinion<T extends Styled>(clothes: T[], occasion: Occasion, focus?: T): string {
  const named = clothes.filter(c => inSentence(c) && !/(?:^|\s)(tops?|bottoms?)\b/i.test(c.name!))
  named.sort((a, b) => Number(b === focus) - Number(a === focus))
  const pairs = named.flatMap((a, i) => named.slice(i + 1).map(b => ({ a, b, ...match(a, b) })))
  const say = (line: string) => line.length <= 110 ? line : ''

  for (const { a, b, muddy, bright, busy } of pairs) {
    const both = `The ${inSentence(a)} and ${inSentence(b)}`
    if (busy) return say(`${both} both have a pattern. Swap one for something plain.`) || `Two patterns compete. Swap one for something plain.`
    if (bright) return say(`${both} compete for attention. Swap one for a quieter colour.`) || 'Swap one strong colour for a quieter one.'
    if (muddy) return say(`${both} are almost the same dark shade. Try one of them lighter.`) || 'Two dark shades run together. Try one of them lighter.'
    if (Math.abs(a.formality - b.formality) > 2) {
      const [smart, casual] = a.formality > b.formality ? [a, b] : [b, a]
      const line = say(`The ${inSentence(smart)} ${verb(inSentence(smart), 'is', 'are')} much smarter than the ${inSentence(casual)}.`)
      if (line) return line
    }
  }

  const strength = ({ a, b, flair }: (typeof pairs)[number]) =>
    flair + Number(mainColour(a.colours).neutral !== mainColour(b.colours).neutral)
  const best = pairs.toSorted((x, y) => strength(y) - strength(x))[0]
  if (best) {
    const { a, b } = best
    const one = mainColour(a.colours), two = mainColour(b.colours)
    const first = inSentence(a), second = inSentence(b)
    if (one.neutral !== two.neutral) {
      const [quiet, loud] = one.neutral ? [first, second] : [second, first]
      const line = say(`The ${quiet} ${verb(quiet, 'makes', 'make')} the ${loud} stand out.`)
      if (line) return line
    }
    if (best.pair) return say(`The ${first} and ${second} match, which ties it all together.`) || 'The matching colours tie it all together.'
    if (best.contrast) {
      const [light, dark] = one.light > two.light ? [first, second] : [second, first]
      const line = say(`The ${light} ${verb(light, 'brightens', 'brighten')} up the ${dark}.`)
      if (line) return line
    }
    const single = clothes.every(c => mainColour(c.colours).name === one.name)
    const line = single ? `Wearing ${one.name} from head to toe is simple and smart.`
      : one.name === two.name ? say(`The ${first} ${verb(first, 'picks', 'pick')} up the ${one.name} in the ${second}.`)
      : say(best.favourite ? `The ${first} and ${second} are an easy match.` : `Try the ${first} with the ${second} for ${setting[occasion]}.`)
    if (line) return line
  }
  const only = named[0]
  if (!only) return `Try these colours together for ${setting[occasion]}.`
  const name = inSentence(only)
  if (only.warmth <= 2) return `Reach for the ${name} on warm days.`
  if (only.warmth >= 4) return `The ${name} ${verb(name, 'adds', 'add')} warmth on cooler days.`
  return `I'd wear the ${name} for ${setting[occasion]}.`
}
