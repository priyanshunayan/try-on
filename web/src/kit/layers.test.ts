import { expect, it } from 'vitest'
import type { BodyPhoto, Category, Item, WorkStatus } from '../../../shared/types.ts'
import { itemStatus, outfitLayers } from './layers.ts'
import { layerBudget } from './useDecoded.ts'

const photo: BodyPhoto = {
  id: '1', status: 'ready', baseUrl: 'base',
  defaults: { shoes: 'plain shoes', top: 'plain top', bottom: 'plain bottom' },
}
function item(category: Category, status: WorkStatus = 'ready'): Item {
  return {
    id: category, category, name: category, createdAt: 0, list: 'closet', inWash: false,
    photoUrl: category + '.jpg', reading: 'ready', colours: [], pattern: 'plain', formality: 1, warmth: 2,
    layer: { status, url: category, clipUrl: category === 'jacket' ? 'mask' : undefined },
  }
}

const items = [item('jacket'), item('dress'), item('top'), item('shoes'), item('bottom'), item('bag', 'none')]

it('stacks in paint order, masking only the top and leaving bags as photos', () => {
  const { layers, tiles } = outfitLayers(photo, items, ['jacket', 'bag', 'bottom', 'top', 'shoes'])
  expect(layers).toEqual([
    { url: 'base' }, { url: 'shoes' }, { url: 'bottom' }, { url: 'top', clipUrl: 'mask' }, { url: 'jacket' },
  ])
  expect(tiles.map(tile => tile.category)).toEqual(['bag'])
  expect(itemStatus(tiles[0]!, true)).toBeUndefined()
})

it('a dress replaces both separates and receives the jacket mask', () => {
  expect(outfitLayers(photo, items, ['top', 'bottom', 'dress', 'jacket']).layers).toEqual([
    { url: 'base' }, { url: 'plain shoes' }, { url: 'dress', clipUrl: 'mask' }, { url: 'jacket' },
  ])
})

it('masks even a default top under a ready jacket', () => {
  expect(outfitLayers(photo, items, ['jacket']).layers[3]).toEqual({ url: 'plain top', clipUrl: 'mask' })
})

it('uses defaults for an unfinished dress and ignores a failed jacket mask', () => {
  const pending = [item('dress', 'working'), item('jacket', 'failed'), item('top')]
  const { layers, tiles } = outfitLayers(photo, pending, ['top', 'dress', 'jacket'])
  expect(layers.map(layer => layer.url)).toEqual(['base', 'plain shoes', 'plain bottom', 'plain top'])
  expect(layers[3]?.clipUrl).toBeUndefined()
  expect(tiles.map(tile => itemStatus(tile, true))).toEqual(['Getting this ready', "Couldn't show this one"])
})

it('shows only worn photos while there is no usable base', () => {
  for (const base of [null, { ...photo, status: 'waiting' as const, baseUrl: undefined }]) {
    const { layers, tiles } = outfitLayers(base, items, ['dress', 'bottom', 'shoes'])
    expect(layers).toEqual([])
    expect(tiles.map(tile => tile.category)).toEqual(['dress', 'shoes'])
  }
})

it.each(['waiting', 'working', 'failed'] as const)('keeps the previous base and defaults while a replacement is %s', status => {
  expect(outfitLayers({ ...photo, status }, items, ['jacket']).layers)
    .toEqual(outfitLayers(photo, items, ['jacket']).layers)
})

it('reserves space for worn layers and upcoming choices before the most recent images', () => {
  const closet = Array.from({ length: 100 }, (_, i) => ({
    ...item('top'), id: String(i), layer: { status: 'ready' as const, url: 'shirt' + i },
  }))
  const outfit = outfitLayers(photo, closet, ['99'])
  const recent = Array.from({ length: 25 }, (_, i) => 'recent' + i)
  expect([...layerBudget(outfit, closet, ['2', '99'], recent)]).toEqual([
    'base', 'plain shoes', 'plain bottom', 'shirt99', 'shirt2', ...recent.slice(0, 19),
  ])
  expect(layerBudget(outfit, closet, closet.map(item => item.id), []).size).toBe(24)
  expect(layerBudget(outfit, closet, [], []).size).toBe(4)
})

it('counts jacket masks and caps decoding even for an oversized flat outfit', () => {
  const onPerson = outfitLayers(photo, items, ['top'])
  expect([...layerBudget(onPerson, items, ['jacket'], [])].slice(-2)).toEqual(['jacket', 'mask'])
  const bags = Array.from({ length: 30 }, (_, i) => ({ ...item('bag'), id: String(i), photoUrl: 'bag' + i }))
  const flat = outfitLayers(null, bags, bags.map(bag => bag.id))
  expect(layerBudget(flat, bags, [], []).size).toBe(24)
})
