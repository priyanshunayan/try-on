import { expect, it } from 'vitest'
import { UserFacingError } from '../contracts.ts'
import { checkPerson, cropAround } from './photo.ts'

const size = { width: 40, height: 60 }
function rect(x: number, y: number, w: number, h: number, mask = Buffer.alloc(40 * 60)) {
  for (let row = y; row < y + h; row++) mask.fill(255, row * 40 + x, row * 40 + x + w)
  return mask
}
const person = rect(12, 4, 15, 52)
const face = rect(16, 5, 6, 8)
const blank = Buffer.alloc(40 * 60)

it('measures the face in original pixels and allows missing shoe labels', () => {
  expect(() => checkPerson(person, face, blank, size, 390)).toThrow(
    'Your face is too small in this photo. Use one taken closer, with your whole body in it.')
  expect(checkPerson(person, face, blank, size, 400)).toMatchObject({ top: 4, height: 52 })
})

it('rejects separated faces even if the bodies touch', () => {
  const two = rect(25, 6, 5, 7, Buffer.from(face))
  expect(() => checkPerson(person, two, blank, size, 400)).toThrow('just you')
})

it('rejects a missing face, a portrait, and a crop through the legs', () => {
  expect(() => checkPerson(person, blank, blank, size, 400)).toThrow(UserFacingError)
  expect(() => checkPerson(rect(12, 4, 15, 22), face, blank, size, 400)).toThrow(UserFacingError)
  const toEdge = rect(12, 4, 15, 56)
  expect(() => checkPerson(toEdge, face, blank, size, 400)).toThrow(UserFacingError)
  expect(checkPerson(toEdge, face, rect(15, 56, 5, 4), size, 400)).toMatchObject({ height: 56 })
})

it('adds margin and shifts a 2:3 crop inside the original at the edge', () => {
  const body = { left: 1, top: 15, width: 9, height: 30 }
  const crop = cropAround(body, size, { width: 400, height: 600 })
  expect(crop.left).toBe(0)
  expect(crop.top).toBeLessThan(150)
  expect(crop.height).toBeGreaterThan(300)
  expect(crop.width / crop.height).toBeCloseTo(2 / 3, 2)
})
