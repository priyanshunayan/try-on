import { expect, it } from 'vitest'
import type { BodyPhoto, Category, Item, WorkStatus } from '../../../shared/types.ts'
import { itemStatus, outfitLayers } from './layers.ts'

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
  for (const base of [null, { ...photo, status: 'waiting' as const }]) {
    const { layers, tiles } = outfitLayers(base, items, ['dress', 'bottom', 'shoes'])
    expect(layers).toEqual([])
    expect(tiles.map(tile => tile.category)).toEqual(['dress', 'shoes'])
  }
})
