import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { dragOffset, easeOut, easeSettle, easeSweep, ms, settleTime, stagger, swipeIndex } from './motion.ts'

it('needs a quarter of the slide on a slow drag in either direction', () => {
  expect(swipeIndex(1, 3, 99, 400, .1)).toBe(1)
  expect(swipeIndex(1, 3, 100, 400, .1)).toBe(0)
  expect(swipeIndex(1, 3, -130, 400, -.1)).toBe(2)
})

it('allows a short flick but ignores a twitch and never skips a slide', () => {
  expect(swipeIndex(1, 4, -14, 400, -.8)).toBe(2)
  expect(swipeIndex(1, 4, 10, 400, .5)).toBe(0)
  expect(swipeIndex(1, 4, -4, 400, -.8)).toBe(1)
  expect(swipeIndex(1, 4, -600, 400, -2)).toBe(2)
})

it('resists outward pulls at both ends and returns to the same slide', () => {
  expect(swipeIndex(0, 3, 200, 400, 1)).toBe(0)
  expect(swipeIndex(2, 3, -200, 400, -1)).toBe(2)
  expect(dragOffset(1, 3, -90, 400)).toBe(-90)
  expect(dragOffset(0, 3, 90, 400)).toBeLessThan(30)
  expect(dragOffset(2, 3, -90, 400)).toBeGreaterThan(-30)
  expect(swipeIndex(0, 1, -200, 400, -1)).toBe(0)
})

it('carries release speed within the tap and screen limits, or settles instantly', () => {
  expect(settleTime(200, 0)).toBe(ms.move)
  expect(settleTime(-200, -1)).toBe(200)
  expect(settleTime(100, 2)).toBe(ms.tap)
  expect(settleTime(200, 1, true)).toBe(0)
  expect(settleTime(0, 1)).toBe(0)
})

it('limits the closet entrance and staggers matches inside the signature budget', () => {
  expect(stagger('hang', 7)).toBe(7 * ms.hang)
  expect(stagger('hang', 8)).toBe(0)
  expect(stagger('hop', 0)).toBe(ms.change)
  expect(stagger('hop', 2) - stagger('hop', 1)).toBe(ms.hop)
  expect(stagger('hop', 10) + ms.change).toBeLessThanOrEqual(ms.signature)
  expect(stagger('hop', 2, true)).toBe(0)
})

it('keeps CSS and JS timings and curves aligned', () => {
  const css = readFileSync(new URL('./motion.css', import.meta.url), 'utf8')
  for (const [key, time] of Object.entries(ms)) expect(css).toContain(`--motion-${key}: ${time}ms`)
  expect(css).toContain('--ease-out: ' + easeOut)
  expect(css).toContain('--ease-sweep: ' + easeSweep)
  expect(css).toContain('--ease-settle: ' + easeSettle)
})
