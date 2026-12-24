// Paints web/public/img/wind/*.webp: how far the breeze may move each part of our drawings.
// Bright moves, black never does. Run `node scripts/wind.ts` after changing a drawing or a spot.
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'

type Spot = readonly [x: number, y: number, rx: number, ry: number, strength: number]
type Still = readonly [x: number, y: number, rx: number, ry: number]
type Drawing = { moves: Spot[]; still?: Still[] }

// All positions are fractions of the picture. Skin is found by colour and always stays still.
const hair: Spot = [.36, .145, .23, .15, 1]
const woman: Still[] = [[.59, .07, .085, .055], [.21, .635, .12, .075], [.27, .5, .06, .06], [.58, .25, .14, .09]]

const drawings: Record<string, Drawing> = {
  dress: { moves: [hair, [.06, .6, .28, .24, 1], [.84, .72, .2, .14, .9], [.5, .77, .34, .1, .8], [.79, .41, .09, .1, 1]], still: woman },
  coat: { moves: [hair, [.12, .66, .3, .24, 1]], still: [...woman, [.45, .86, .16, .1], [.85, .8, .16, .18]] },
  knit: { moves: [hair, [.52, .69, .5, .11, .9]], still: woman },
  yellow: { moves: [hair], still: woman },
  suit: { moves: [hair, [.44, .47, .14, .06, .6]], still: woman },
  wear: { moves: [[.19, .5, .14, .24, .8], [.53, .5, .14, .24, .8], [.795, .52, .155, .24, .7]], still: [[.37, .6, .1, .4]] },
  'wear-tall': { moves: [[.2, .44, .19, .18, .7], [.8, .41, .18, .17, .7], [.2, .57, .1, .06, .5], [.8, .57, .1, .07, .5]],
    still: [[.52, .6, .14, .3], [.52, .25, .16, .12]] },
  shirt: { moves: [[.5, .61, .19, .12, .6], [.31, .48, .07, .1, .6], [.68, .48, .07, .1, .6]] },
  'shirt-tall': { moves: [[.5, .66, .32, .09, .5], [.17, .57, .13, .09, .5], [.83, .57, .13, .09, .5]] },
  mirror: { moves: [[.15, .12, .17, .12, 1], [.76, .13, .13, .1, 1]],
    still: [[.33, .075, .045, .055], [.655, .1, .055, .045]] },
  shop: { moves: [[.84, .08, .17, .16, .8], [.2, .8, .24, .38, .8], [.24, .46, .05, .1, .9], [.19, .25, .17, .14, .6]],
    still: [[.77, .24, .075, .1], [.86, .25, .03, .06]] },
  'shop-tall': { moves: [[.87, .15, .17, .09, .7], [.25, .6, .28, .22, .7], [.27, .37, .06, .07, .8], [.22, .25, .16, .08, .5]],
    still: [[.81, .24, .1, .05], [.9, .27, .04, .03]] },
  same: { moves: [[.22, .06, .09, .1, .7], [.37, .54, .12, .2, .7], [.38, .37, .03, .07, .8], [.37, .27, .08, .08, .5], [.71, .55, .23, .24, .8]],
    still: [[.25, .13, .035, .05], [.3, .8, .16, .3]] },
  'same-tall': { moves: [[.5, .27, .42, .13, .5], [.24, .36, .15, .08, .6], [.78, .84, .28, .2, .6], [.79, .68, .06, .08, .7], [.77, .57, .16, .07, .5]],
    still: [[.35, .43, .08, .045]] },
  street: { moves: [[.09, .18, .055, .08, .8], [.29, .13, .04, .04, .3], [.43, .32, .08, .1, 1], [.675, .16, .05, .055, .5],
    [.865, .17, .05, .07, .6], [.07, .62, .12, .2, 1], [.45, .7, .13, .18, .9]],
    still: [[.138, .21, .02, .045], [.32, .16, .025, .04], [.523, .21, .02, .045], [.71, .19, .025, .055], [.905, .2, .02, .045],
      [.14, .75, .05, .12], [.66, .72, .05, .1], [.46, .49, .04, .06]] },
  'street-tall': { moves: [[.24, .05, .06, .04, .3], [.28, .21, .1, .08, .7], [.42, .19, .07, .07, .6], [.66, .15, .1, .055, .5],
    [.8, .06, .08, .06, .5], [.18, .67, .18, .16, .9], [.48, .6, .09, .1, .5]],
    still: [[.36, .2, .045, .05], [.72, .19, .055, .055], [.86, .08, .035, .035], [.29, .075, .03, .03], [.53, .1, .035, .035],
      [.33, .75, .08, .12], [.68, .7, .1, .15]] },
}

const WIDTH = 240
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t) }

function isSkin(r: number, g: number, b: number) {
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  if (max < 90 || !delta || max !== r) return false
  const hue = 60 * (g - b) / delta
  const saturation = delta / max
  return hue > 12 && hue < 36 && saturation > .26 && saturation < .68
}

mkdirSync('web/public/img/wind', { recursive: true })
for (const [name, { moves, still = [] }] of Object.entries(drawings)) {
  const { data, info } = await sharp(`web/public/img/${name}.webp`).flatten({ background: '#2356d6' })
    .resize(WIDTH, null, { kernel: 'nearest' }).raw().toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  const far = height + width
  const distance = new Float32Array(width * height).fill(far)
  const inside = (list: Still[], x: number, y: number) =>
    list.some(([cx, cy, rx, ry]) => Math.hypot((x / width - cx) / rx, (y / height - cy) / ry) < 1)
  const skin = (x: number, y: number) => {
    const i = (y * width + x) * channels
    return isSkin(data[i]!, data[i + 1]!, data[i + 2]!)
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let count = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && skin(x + dx, y + dy)) count++
    }
    // Lone pixels are paper texture or stitching. A patch is skin.
    if (count > 5 || inside(still, x, y)) distance[y * width + x] = 0
  }
  // Two passes give the distance to the nearest still pixel.
  const relax = (x: number, y: number, steps: number[][]) => {
    const i = y * width + x
    for (const [dx, dy, cost] of steps as [number, number, number][]) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) {
        distance[i] = Math.min(distance[i]!, distance[(y + dy) * width + x + dx]! + cost)
      }
    }
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) relax(x, y, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]])
  for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) relax(x, y, [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]])

  const mask = Buffer.alloc(width * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let push = 0
    for (const [cx, cy, rx, ry, strength] of moves) {
      push = Math.max(push, strength * smooth(1.25 - 1.25 * Math.hypot((x / width - cx) / rx, (y / height - cy) / ry)))
    }
    mask[y * width + x] = Math.round(255 * push * smooth((distance[y * width + x]! / height - .008) / .05))
  }
  await sharp(mask, { raw: { width, height, channels: 1 } }).webp({ lossless: true }).toFile(`web/public/img/wind/${name}.webp`)
}
