import { afterEach, expect, it, vi } from 'vitest'
import type { Category, Item, Suggestion } from '../../kit/index.ts'
import { availability, hadRemoval, inSentence, mainItems, missingClothes, setRemoval, wearToday } from './outfits.ts'

function item(category: Category, name: string, fields: Partial<Item> = {}): Item {
  return {
    category, name, id: category, list: 'closet', inWash: false, reading: 'ready', layer: { status: 'none' },
    colours: ['white'], pattern: 'plain', warmth: 2, formality: 2, createdAt: 0, photoUrl: '', ...fields,
  }
}

const shirt = item('top', 'Striped T-shirt')
const jeans = item('bottom', 'Cream jeans')
const dress = item('dress', 'Red dress')
const jacket = item('jacket', 'Yellow jacket')

afterEach(() => vi.unstubAllGlobals())

it('names the other main clothes regardless of upload order and keeps T-shirt capitalized', () => {
  expect(inSentence(shirt.name)).toBe('striped T-shirt')
  expect(inSentence('T-shirt')).toBe('T-shirt')
  expect(mainItems([shirt, jeans, jacket], shirt)).toBe('Yellow jacket and cream jeans')
  expect(mainItems([shirt, jeans], jeans)).toBe('Striped T-shirt')
  expect(mainItems([dress], dress)).toBe('Red dress')
})

it('asks for the missing half of a pair even if a dress is available', () => {
  expect(missingClothes(shirt, [dress, jacket])).toMatch(/bottom/)
  expect(missingClothes(jeans, [dress])).toMatch(/top/)
  expect(missingClothes(jacket, [shirt])).toMatch(/bottom or a dress/)
  expect(missingClothes(jacket, [shirt, jeans])).toBeUndefined()
  expect(missingClothes(jacket, [dress])).toBeUndefined()
  expect(missingClothes(dress, [])).toBeUndefined()
  expect(availability([dress], 1)).toBe('')
})

it('flags missing and washed items and only allows a wishlist item in its own preview', () => {
  const wish = { ...shirt, list: 'wishlist' } as const
  const unavailable = availability([{ ...jeans, inWash: true }], 2)
  expect(unavailable).toContain('no longer')
  expect(unavailable).toContain('In the wash: Cream jeans')
  expect(availability([wish, jeans], 2)).toContain('no longer')
  expect(availability([wish, jeans], 2, wish.id)).toBe('')
})

it('remembers a deletion even after the server shortens the saved outfit', () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    setItem: storage.set.bind(storage), getItem: storage.get.bind(storage), removeItem: storage.delete.bind(storage),
  })
  setRemoval('affected', true)
  expect(hadRemoval('affected')).toBe(true)
  expect(hadRemoval('other')).toBe(false)
  setRemoval('affected', false)
  expect(hadRemoval('affected')).toBe(false)
})

it('passes just the selected outfit to Today with the local date and everyday occasion', () => {
  const setItem = vi.fn()
  vi.stubGlobal('localStorage', { setItem })
  const now = new Date(2026, 0, 5, 0, 1)
  vi.spyOn(now, 'toISOString').mockReturnValue('2026-01-04T18:31:00.000Z')
  const outfit: Suggestion = { itemIds: ['jeans', 'shirt'], occasion: 'work', reason: 'These colours go well together.' }
  wearToday(outfit, now)
  const [key, value] = setItem.mock.calls[0]!
  expect(key).toBe('swish-today')
  expect(JSON.parse(value)).toEqual({ ...outfit, date: '2026-01-05', occasion: 'everyday' })
})
