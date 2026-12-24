import sharp from 'sharp'
import type { BaseMeta, PreparedBase, PreparedLayer } from '../contracts.ts'
import { align } from './align.ts'
import { baseMasks, belowChin, type BaseMasks } from './head.ts'
import { addShadow, jacketClip, removeShirt } from './jacket.ts'
import { clamp, snapToEdges } from './pixels.ts'
import type { Key, Slot } from './prompts.ts'
import { withoutClothesRim } from './rim.ts'
import { FIXED, H, L, load, probability, RGBA, segment, W, type Segmentation } from './segment.ts'

// Arms follow sleeves. Pockets can be mistaken for bags on the otherwise bag-free render.
const TAKE = {
  top: [L.upper, L.dress, L.armL, L.armR, L.scarf, L.bag],
  bottom: [L.pants, L.skirt, L.belt, L.legL, L.legR],
  jacket: [L.upper, L.dress, L.armL, L.armR, L.bag],
  dress: [L.upper, L.dress, L.skirt, L.pants, L.belt, L.armL, L.armR, L.legL, L.legR, L.scarf],
  shoes: [L.shoeL, L.shoeR, L.legL, L.legR],
}

async function includeAnkles(alpha: Buffer, seg: Segmentation, render: Buffer, base: BaseMasks) {
  // Socks and ankles are often labelled as shoes.
  const shoes = snapToEdges(await probability(seg, TAKE.shoes), render, W)
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = Math.max(alpha[i]!, Math.min(shoes[i]!, 255 - Math.min(255, base.shoes[i]! * 2)))
  }
}

async function replaceCollar(alpha: Buffer, seg: Segmentation, base: BaseMasks) {
  const skin = await probability(seg, [L.face])
  const background = await probability(seg, [L.background])
  const collar = base.chin.y + 4 * base.chin.blend
  for (let i = 0; i < alpha.length; i++) {
    const neck = base.upper[i]! > 40 ? skin[i]! : 0
    const nearCollar = base.upper[i]! > 15 && Math.floor(i / W) < collar
    alpha[i] = Math.max(alpha[i]!, neck, nearCollar ? 255 - Math.min(255, background[i]! * 2) : 0)
  }
}

async function includeHair(slot: Slot, alpha: Buffer, seg: Segmentation, render: Buffer, base: BaseMasks) {
  if (slot === 'bottom' || slot === 'shoes') return
  const hair = await probability(seg, [L.hair])
  // Cut hair and garment as one shape to avoid a seam.
  const both = snapToEdges(await probability(seg, [...TAKE[slot], L.hair]), render, W)
  for (let i = 0; i < alpha.length; i++) {
    if (hair[i]! > 12) alpha[i] = Math.max(alpha[i]!, both[i]! * belowChin(i, base.chin))
  }
  return hair
}

function cutout(render: Buffer, alpha: Buffer, base: BaseMasks, head: Buffer, hair?: Buffer) {
  const rgba = Buffer.alloc(W * H * 4)
  for (let i = 0; i < alpha.length; i++) {
    const edge = clamp((alpha[i]! / 255 - 0.45) / 0.3)
    const hairHere = hair ? belowChin(i, base.chin) * Math.min(1, Math.max(hair[i]!, base.hair[i]!) / 60) : 0
    const keepHead = clamp((Math.min(base.head[i]!, head[i]!) / 255 - 0.5) / 0.3)
    const opacity = edge * (1 - (1 - hairHere) * keepHead)
    rgba[4 * i] = render[3 * i]!
    rgba[4 * i + 1] = render[3 * i + 1]!
    rgba[4 * i + 2] = render[3 * i + 2]!
    rgba[4 * i + 3] = Math.round(255 * opacity)
  }
  return rgba
}

async function cut(slot: Slot, render: Buffer, seg: Segmentation, base: BaseMasks, key?: Key): Promise<PreparedLayer> {
  const alpha = snapToEdges(await probability(seg, TAKE[slot]), render, W)
  if (slot === 'jacket') {
    if (!key) throw new Error('Missing jacket colour key')
    await removeShirt(render, alpha, key)
  }
  if (slot === 'bottom' || slot === 'dress') await includeAnkles(alpha, seg, render, base)
  if (slot === 'top' || slot === 'dress') await replaceCollar(alpha, seg, base)
  const head = await probability(seg, FIXED)
  const hair = await includeHair(slot, alpha, seg, render, base)
  const rgba = cutout(render, alpha, base, head, hair)
  let clip
  if (slot === 'jacket') {
    const background = await probability(seg, [L.background])
    await addShadow(rgba, head, background)
    clip = await jacketClip(rgba, render, seg, background)
  }
  const layer = await sharp(rgba, { raw: RGBA }).webp({ quality: 90, alphaQuality: 95 }).toBuffer()
  return clip ? { layer, clip } : { layer }
}

export async function cutBase(modelDir: string, reference: Buffer): Promise<Omit<PreparedBase, 'reference'>> {
  const rgb = await load(reference)
  const seg = await segment(modelDir, rgb)
  const masks = await baseMasks(seg)
  const base = await withoutClothesRim(rgb, seg, masks)
  const top = await cut('top', rgb, seg, masks)
  const bottom = await cut('bottom', rgb, seg, masks)
  const shoes = await cut('shoes', rgb, seg, masks)
  return {
    base, meta: { chin: masks.chin },
    defaults: { top: top.layer, bottom: bottom.layer, shoes: shoes.layer },
  }
}

export async function cutLayer(modelDir: string, reference: Buffer, meta: BaseMeta,
                               image: Buffer, slot: Slot, key?: Key) {
  const base = await load(reference)
  const baseSeg = await segment(modelDir, base)
  const head = await probability(baseSeg, FIXED)
  const render = await align(base, await load(image), head)
  // Wait until after inference to expand the remaining full-resolution masks.
  const seg = await segment(modelDir, render)
  const masks = await baseMasks(baseSeg, meta.chin, head)
  return cut(slot, render, seg, masks, key)
}
