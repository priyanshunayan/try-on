import type { Category, Item, Suggestion } from '../../kit/index.ts'

export const categoryNames: Record<Category, string> = {
  top: 'Top', bottom: 'Bottom', dress: 'Dress', jacket: 'Jacket', shoes: 'Shoes', bag: 'Bag', accessory: 'Accessory',
}

export function inSentence(name: string) {
  return name.replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase())
}

export function mainItems(items: Item[], focus?: Item) {
  const names = ['jacket', 'dress', 'top', 'bottom', 'shoes', 'bag', 'accessory']
    .map(category => items.find(i => i.category === category && i.id !== focus?.id)?.name)
    .filter(name => !!name)
  if (!names[0]) return focus?.name ?? 'Saved outfit'
  return names[1] ? names[0] + ' and ' + inSentence(names[1]) : names[0]
}

export function missingClothes(item: Item, closet: Item[]) {
  const has = (category: Category) => closet.some(i => i.category === category)
  if (item.category === 'dress') return
  if (item.category === 'top') return has('bottom') ? undefined : 'Add a bottom to go with this top.'
  if (item.category === 'bottom') return has('top') ? undefined : 'Add a top to go with this bottom.'
  if (has('dress') || (has('top') && has('bottom'))) return
  if (has('top')) return 'Add a bottom or a dress.'
  if (has('bottom')) return 'Add a top or a dress.'
  return 'Add a dress or a top and a bottom.'
}

export function availability(items: Item[], expected: number, wishlistId?: string) {
  const missing = !expected || items.length !== expected || items.some(i => i.list !== 'closet' && i.id !== wishlistId)
  const washing = items.filter(i => i.inWash).map(i => i.name)
  return [
    missing && 'An item is no longer in your closet.',
    washing.length && 'In the wash: ' + washing.join(', ') + '.',
  ].filter(Boolean).join(' ')
}

// Deletion also strips the ID from saved outfits, so remember affected outfits in this tab.
export function setRemoval(id: string, removed: boolean) {
  const key = 'swish-removed-from-' + id
  try {
    if (removed) sessionStorage.setItem(key, '1')
    else sessionStorage.removeItem(key)
  } catch { /* Storage is optional. */ }
}

export function hadRemoval(id: string) {
  try { return !!sessionStorage.getItem('swish-removed-from-' + id) } catch { return false }
}

export function wearToday({ itemIds, reason }: Suggestion, now = new Date()) {
  const two = (n: number) => String(n).padStart(2, '0')
  const date = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-')
  localStorage.setItem('swish-today', JSON.stringify({ date, occasion: 'everyday', itemIds, reason }))
}
