import type { Occasion } from '../../shared/types.ts'
import type { StylistItem } from '../contracts.ts'
import type { mainColour } from './colours.ts'

const setting = { weekend: 'the weekend', everyday: 'a day out', work: 'work', evening: 'an evening out' }
type Garment = StylistItem & { colour: ReturnType<typeof mainColour> }

function inSentence(name: string) {
  const clean = name.replace(/[.!?\s]+/g, ' ').trim()
  return clean.replace(/^\p{Lu}(?=\p{Ll})/u, letter => letter.toLowerCase())
}

export function reason(clothes: Garment[], occasion: Occasion, mustInclude?: string) {
  const named = clothes.filter(c => c.name.trim() && !/(?:^|\s)(tops?|bottoms?)\b/i.test(c.name))
  named.sort((a, b) => Number(b.id === mustInclude) - Number(a.id === mustInclude))
  const neutral = named.find(c => c.colour.neutral)
  const bright = named.find(c => !c.colour.neutral)
  const first = neutral ?? named[0]
  if (!first) return `Try these colours together for ${setting[occasion]}.`
  const name = inSentence(first.name)
  const plural = /(?<!s)s$/i.test(name)
  const other = bright && bright !== first ? bright : named.find(c => c !== first)
  if (other) {
    const second = inSentence(other.name)
    let line = `Try the ${name} with the ${second} for ${setting[occasion]}.`
    if (neutral && bright) {
      line = `The ${name} ${plural ? 'make' : 'makes'} the ${second} stand out.`
    } else if (first.colour.name === other.colour.name) {
      line = `The ${name} ${plural ? 'pick' : 'picks'} up the ${first.colour.name} in the ${second}.`
    }
    if (line.length <= 90) return line
  }
  if (first.warmth <= 2) return `Reach for the ${name} on warm days.`
  if (first.warmth >= 4) return `The ${name} ${plural ? 'add' : 'adds'} warmth on cooler days.`
  return `I'd wear the ${name} for ${setting[occasion]}.`
}
