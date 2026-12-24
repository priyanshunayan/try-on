import { distance, match } from '../../../../shared/style.ts'
import { OCCASIONS, type Category, type Item, type Occasion, type Suggestion } from '../../kit/index.ts'

export function localDate(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function sameItems(a: string[], b: string[]) {
  return a.length === b.length && a.every(id => b.includes(id))
}

export function readToday(items: Item[], date: string): Suggestion | undefined {
  try {
    const entry = JSON.parse(localStorage.getItem('swish-today') ?? 'null')
    if (entry?.date !== date || !OCCASIONS.includes(entry.occasion) || typeof entry.reason !== 'string'
      || !Array.isArray(entry.itemIds) || !entry.itemIds.length) return
    const worn = items.filter(i => i.list === 'closet' && !i.inWash && entry.itemIds.includes(i.id))
    const categories = new Set(worn.map(i => i.category))
    if (categories.size !== entry.itemIds.length ||
      (categories.has('dress') && (categories.has('top') || categories.has('bottom')))) return
    return { occasion: entry.occasion, itemIds: entry.itemIds, reason: entry.reason }
  } catch {
    return
  }
}

export function remember(outfit: Suggestion, date: string) {
  const { occasion, itemIds, reason } = outfit
  try {
    localStorage.setItem('swish-today', JSON.stringify({ date, occasion, itemIds, reason }))
  } catch {
    // Today still works when the browser blocks storage.
  }
}

// Match the inputs the stylist sees. Preparing a layer or saving a favourite
// shouldn't replace the suggestions while someone is trying on clothes.
export function closetKey(items: Item[]) {
  return JSON.stringify(items.map(i => [i.id, i.name, i.category, i.colours, i.pattern, i.formality, i.warmth, i.fit]))
}

export function ranked(items: Item[], worn: Item[], category: Category, occasion: Occasion) {
  const rest = worn.filter(i => i.category !== category)
  const cost = (item: Item) => rest.reduce((sum, other) => {
    const { clash, flair } = match(item, other)
    return sum + clash - flair
  }, distance(item, occasion))
  return items.filter(i => i.category === category).sort((a, b) => cost(a) - cost(b))
}

export function switchBase(items: Item[], worn: Item[], occasion: Occasion) {
  const extras = worn.filter(i => i.category !== 'dress' && i.category !== 'top' && i.category !== 'bottom')
  if (worn.some(i => i.category === 'dress')) {
    const top = ranked(items, extras, 'top', occasion)[0]
    const bottom = top && ranked(items, [...extras, top], 'bottom', occasion)[0]
    if (top && bottom) return [top, bottom, ...extras]
  } else {
    const dress = ranked(items, extras, 'dress', occasion)[0]
    if (dress) return [dress, ...extras]
  }
}
