import type { BodyPhoto, Category, Item } from '../../../shared/types.ts'

type ImageLayer = { url: string; clipUrl?: string }

/** Bags and accessories appear beside the person instead. */
export const onBody = (item: Item) => item.category !== 'bag' && item.category !== 'accessory'

export function outfitLayers(photo: BodyPhoto | null, items: readonly Item[], worn: readonly string[]) {
  const chosen = items.filter(item => worn.includes(item.id))
  const dress = chosen.some(item => item.category === 'dress')
  const outfit = chosen.filter(item => !dress || (item.category !== 'top' && item.category !== 'bottom'))
  const layers: ImageLayer[] = []
  if (!photo?.baseUrl) return { layers, tiles: outfit, outfit }

  const ready = (item: Item) => onBody(item) && item.reading === 'ready'
    && item.layer.status === 'ready' && !!item.layer.url
  const prepared = outfit.filter(ready)
  const layer = (category: Category) => prepared.find(item => item.category === category)?.layer
  const jacket = layer('jacket')
  function add(url?: string, clipUrl?: string) {
    if (url) layers.push(clipUrl ? { url, clipUrl } : { url })
  }
  add(photo.baseUrl)
  add(layer('shoes')?.url ?? photo.defaults?.shoes)
  if (layer('dress')) {
    add(layer('dress')?.url, jacket?.clipUrl)
  } else {
    add(layer('bottom')?.url ?? photo.defaults?.bottom)
    add(layer('top')?.url ?? photo.defaults?.top, jacket?.clipUrl)
  }
  add(jacket?.url)
  return { layers, tiles: outfit.filter(item => !ready(item)), outfit }
}

export function itemStatus(item: Item, onPerson = false) {
  if (item.reading === 'failed' || item.layer.status === 'failed') return "Couldn't show this one"
  if (item.reading === 'waiting' || item.reading === 'working' ||
      item.layer.status === 'waiting' || item.layer.status === 'working' ||
      (onPerson && onBody(item))) return 'Getting this ready'
}
