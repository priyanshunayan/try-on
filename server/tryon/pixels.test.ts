import { describe, expect, it } from 'vitest'
import { warp } from './align.ts'
import { belowChin } from './head.ts'
import { box, largestArea, snapToEdges } from './pixels.ts'
import { probability } from './segment.ts'

describe('cutout pixels', () => {
  it('finds the largest four-connected area without wrapping rows or including diagonals', () => {
    const mask = Buffer.from([
      0, 0, 0, 255,
      128, 255, 0, 0,
      255, 127, 255, 0,
    ])
    expect([...largestArea(mask, 4)]).toEqual([
      0, 0, 0, 0,
      255, 255, 0, 0,
      255, 0, 0, 0,
    ])
  })

  it('averages only in-bounds pixels at the borders', () => {
    const values = Float32Array.of(0, 2, 10, 2, 4, 12)
    box(values, 3, 1)
    expect([...values]).toEqual([2, 5, 7, 2, 5, 7])
  })

  it('snaps the soft mask to a high-contrast edge, keeping subpixel coverage', () => {
    const mask = Buffer.from([0, 50, 205, 255])
    const rgb = Buffer.from([0, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255])
    expect([...snapToEdges(mask, rgb, 4)]).toEqual([25, 25, 229, 229])
  })

  it('bilinearly samples all channels and extends edge pixels', () => {
    const rgb = Buffer.from([0, 1, 2, 20, 21, 22, 40, 41, 42, 60, 61, 62])
    const moved = warp(rgb, 2, 2, { cx: 0, cy: 0, dx: 0.5, dy: 0.5, scale: 1 })
    expect([...moved]).toEqual([30, 31, 32, 40, 41, 42, 50, 51, 52, 60, 61, 62])
  })

  it('blends new hair in across the chin', () => {
    const chin = { y: 12, blend: 4 }
    expect([7, 10, 12, 15].map(y => belowChin(y * 1024, chin))).toEqual([0, 0.5, 1, 1])
  })

  it('combines label probabilities even for very large logits', async () => {
    const data = Float32Array.of(1000, 0, 1000, 1, 1000, 1)
    const mask = await probability({ data, w: 2, h: 1, classes: 3 }, [1, 2], 2, 1)
    expect([...mask]).toEqual([170, 215])
  })
})
