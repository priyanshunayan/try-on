import sharp from 'sharp'
import { H, MONO, RGB, W } from './segment.ts'
import { clamp } from './pixels.ts'

type Shift = { dx: number; dy: number; scale: number }
type Transform = Shift & { cx: number; cy: number }
const identity = { dx: 0, dy: 0, scale: 1, cx: 0, cy: 0 }
const width = W / 2, height = H / 2

function headPoints(mask: Buffer) {
  const points: number[] = []
  let cx = 0, cy = 0
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]! <= 160) continue
    const x = i % width, y = Math.floor(i / width)
    points.push(x, y)
    cx += x
    cy += y
  }
  const count = points.length / 2
  return { points, count, cx: cx / count, cy: cy / count }
}

function matchHead(base: Buffer, render: Buffer, mask: Buffer): Transform {
  const { points, count, cx, cy } = headPoints(mask)
  if (count < 200) return identity

  function cost({ dx, dy, scale }: Shift, samples: number) {
    const step = Math.max(1, Math.floor(count / samples))
    let sum = 0, used = 0
    for (let i = 0; i < count; i += step) {
      const x = points[2 * i]!, y = points[2 * i + 1]!
      const u = Math.round(cx + (x - cx) * scale + dx)
      const v = Math.round(cy + (y - cy) * scale + dy)
      if (u < 0 || v < 0 || u >= width || v >= height) continue
      sum += Math.abs(base[y * width + x]! - render[v * width + u]!)
      used++
    }
    return used ? sum / used : Infinity
  }

  // Search shifts and scales jointly. A coarse shift grid alone can pick the wrong scale.
  function search(origin: Shift, range: number, scales: number[], samples: number) {
    let best = { ...origin, cost: cost(origin, samples) }
    for (const dk of scales) {
      for (let dy = -range; dy <= range; dy++) {
        for (let dx = -range; dx <= range; dx++) {
          const shift = { dx: origin.dx + dx, dy: origin.dy + dy, scale: origin.scale + dk }
          const error = cost(shift, samples)
          if (error < best.cost - 1e-6) best = { ...shift, cost: error }
        }
      }
    }
    return best
  }

  const coarse = search(identity, 20, [0, -0.01, 0.01, -0.02, 0.02, -0.03, 0.03, -0.04, 0.04], 900)
  const best = search(coarse, 2, [0, -0.0075, -0.005, -0.0025, 0.0025, 0.005, 0.0075], 6000)
  // Small errors in scale move the feet much more than the head.
  if (best.cost > cost(identity, 6000) * 0.8) return identity
  return { dx: best.dx * 2, dy: best.dy * 2, scale: best.scale, cx: cx * 2, cy: cy * 2 }
}

export function warp(src: Buffer, w: number, h: number, t: Transform) {
  if (!t.dx && !t.dy && t.scale === 1) return src
  const out = Buffer.alloc(src.length)
  for (let y = 0; y < h; y++) {
    const v = t.cy + (y - t.cy) * t.scale + t.dy
    const y0 = Math.min(h - 2, Math.max(0, Math.floor(v)))
    const fy = clamp(v - y0)
    for (let x = 0; x < w; x++) {
      const u = t.cx + (x - t.cx) * t.scale + t.dx
      const x0 = Math.min(w - 2, Math.max(0, Math.floor(u)))
      const fx = clamp(u - x0)
      for (let c = 0; c < 3; c++) {
        const i = (y0 * w + x0) * 3 + c, j = i + w * 3
        const top = src[i]! * (1 - fx) + src[i + 3]! * fx
        const bottom = src[j]! * (1 - fx) + src[j + 3]! * fx
        out[(y * w + x) * 3 + c] = top * (1 - fy) + bottom * fy
      }
    }
  }
  return out
}

export async function align(base: Buffer, render: Buffer, head: Buffer) {
  const grey = (rgb: Buffer) => sharp(rgb, { raw: RGB }).resize(width, height)
    .greyscale().extractChannel(0).raw().toBuffer()
  const mask = await sharp(head, { raw: MONO }).resize(width, height).extractChannel(0).raw().toBuffer()
  return warp(render, W, H, matchHead(await grey(base), await grey(render), mask))
}
