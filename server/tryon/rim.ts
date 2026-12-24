import sharp from 'sharp'
import { belowChin, type BaseMasks } from './head.ts'
import { clamp } from './pixels.ts'
import { H, L, MONO, probability, RGB, W, type Segmentation } from './segment.ts'

function soften(mask: Buffer, sigma: number) {
  return sharp(mask, { raw: MONO }).blur(sigma).extractChannel(0).raw().toBuffer()
}

async function backgroundFill(base: Buffer, back: Buffer) {
  const threshold = (v: number) => v > 250 ? 255 : 0
  const clean = await soften(Buffer.from(back.map(threshold)), 3)
  const known = Buffer.from(clean.map(threshold))
  const masked = Buffer.alloc(W * H * 3)
  for (let i = 0; i < known.length; i++) {
    if (known[i]) {
      for (let c = 0; c < 3; c++) masked[3 * i + c] = base[3 * i + c]!
    }
  }
  async function spread(sigma: number) {
    const fill = await sharp(masked, { raw: RGB }).blur(sigma).raw().toBuffer()
    return { fill, weight: await soften(known, sigma) }
  }
  // Use nearby shading where possible, and a wider sample deep inside the silhouette.
  return { local: await spread(25), wide: await spread(90) }
}

async function removalMask(seg: Segmentation, masks: BaseMasks, back: Buffer) {
  const replace = [L.pants, L.shoeL, L.shoeR, L.armL, L.armR, L.bag]
  const cloth = await probability(seg, [L.upper, L.belt, L.skirt, L.dress, ...replace])
  const lower = await probability(seg, replace)
  const keep = Buffer.from(masks.head)
  // Don't erase the original hair until the new hair fully covers it.
  const offset = W * Math.ceil(masks.chin.blend)
  for (let i = 0; i < cloth.length; i++) {
    const hair = Math.trunc(masks.hair[i]! * belowChin(Math.max(0, i - offset), masks.chin))
    if (!hair) continue
    cloth[i] = Math.max(cloth[i]!, hair)
    lower[i] = Math.max(lower[i]!, hair)
    keep[i] = Math.max(0, keep[i]! - hair)
  }
  const wide = await soften(cloth, 5), near = await soften(back, 14), lowerWide = await soften(lower, 6)
  return (i: number) => Math.min(1, wide[i]! / 12)
    * Math.max(Math.min(1, lowerWide[i]! / 12), clamp((near[i]! - 25) / 30))
    * (1 - Math.min(1, keep[i]! / 128))
}

export async function withoutClothesRim(base: Buffer, seg: Segmentation, masks: BaseMasks) {
  const back = await probability(seg, [L.background])
  const removal = await removalMask(seg, masks, back)
  const { local, wide } = await backgroundFill(base, back)
  const out = Buffer.from(base)
  for (let i = 0; i < back.length; i++) {
    const a = removal(i)
    if (!a) continue
    const weight = local.weight[i]!
    const t = clamp((weight - 50) / 60)
    for (let c = 0; c < 3; c++) {
      const p = 3 * i + c
      const tight = weight ? 255 * local.fill[p]! / weight : 0
      const broad = 255 * wide.fill[p]! / Math.max(1, wide.weight[i]!)
      out[p] = base[p]! * (1 - a) + Math.min(255, tight * t + broad * (1 - t)) * a
    }
  }
  return sharp(out, { raw: RGB }).webp({ quality: 92 }).toBuffer()
}
