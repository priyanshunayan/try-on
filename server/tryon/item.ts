import sharp from 'sharp'
import type { Category } from '../../shared/types.ts'
import { clamp, regions, snapToEdges } from './pixels.ts'
import { L, probability, segment } from './segment.ts'

// What to keep when a model wears the item in a shop photo.
const GARMENT: Record<Category, number[]> = {
  top: [L.upper, L.dress], jacket: [L.upper, L.dress], dress: [L.upper, L.dress, L.skirt, L.belt],
  bottom: [L.pants, L.skirt, L.dress, L.belt], shoes: [L.shoeL, L.shoeR], bag: [L.bag], accessory: [L.sunglasses, L.hat, L.belt, L.scarf],
}
const PERSON = [L.face, L.hair, L.armL, L.armR, L.legL, L.legR]
type Colour = [number, number, number]

const area = (mask: Buffer) => mask.reduce((n, v) => n + Number(v >= 128), 0)

function difference(rgb: Buffer, i: number, colour: Colour) {
  return Math.max(...colour.map((c, channel) => Math.abs(rgb[3 * i + channel]! - c)))
}

function borderColour(rgb: Buffer, width: number): Colour {
  const last = rgb.length / 3 - width
  const pixels = Array.from({ length: width }, (_, x) => [x, last + x]).flat()
  for (let i = 0; i <= last; i += width) pixels.push(i, i + width - 1)
  const middle = (channel: number) => pixels.map(i => rgb[3 * i + channel]!).sort((a, b) => a - b)[pixels.length >> 1]!
  return [middle(0), middle(1), middle(2)]
}

/** Fills holes in the cloth, but not gaps that show the background. Drops stray specks. */
export function tidyMask(mask: Buffer, rgb: Buffer, width: number, share = 0.08) {
  const back = borderColour(rgb, width)
  const height = mask.length / width
  for (const hole of regions(mask.map(v => 255 - v), width)) {
    const outside = hole.some(i => i % width === 0 || i % width === width - 1 || i < width || i >= width * (height - 1))
    const gap = hole.reduce((sum, i) => sum + difference(rgb, i, back), 0) / hole.length < 24
    if (!outside && !gap) for (const i of hole) mask[i] = 255
  }
  const parts = [...regions(mask, width)]
  const largest = Math.max(0, ...parts.map(part => part.length))
  const keep = Buffer.alloc(mask.length)
  for (const part of parts) if (part.length > largest * share) for (const i of part) keep[i] = 255
  return keep
}

async function itemMask(modelDir: string, rgb: Buffer, width: number, height: number, category: Category) {
  const seg = await segment(modelDir, rgb, width, height)
  const mask = async (labels: number[]) => probability(seg, labels, width, height)
  const all = (await mask([L.background])).map(v => 255 - v) as Buffer
  const worn = area(await mask(PERSON)) > area(all) * 0.04
  if (!worn) {
    // Hands or feet at the edge of a photo taken from above.
    const extra = await mask(category === 'shoes' ? PERSON : [...PERSON, L.shoeL, L.shoeR])
    return all.map((v, i) => Math.max(0, v - extra[i]!)) as Buffer
  }
  const garment = await mask(GARMENT[category])
  return area(garment) > area(all) * 0.05 ? garment : all
}

/** The item on a transparent background, or nothing when it can't be told apart from the rest of the photo. */
export async function cutItem(modelDir: string, photo: Buffer, category: Category, plainBackground = false) {
  const { data: rgb, info: { width, height } } = await sharp(photo).autoOrient()
    .resize(768, 768, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const found = await itemMask(modelDir, rgb, width, height, category)
  if (plainBackground) {
    const back = borderColour(rgb, width)
    for (let i = 0; i < found.length; i++) if (difference(rgb, i, back) > 26) found[i] = 255
  }
  const solid = tidyMask(found, rgb, width, category === 'shoes' || category === 'accessory' ? 0.15 : 0.6)
  const share = area(solid) / solid.length
  if (share < 0.02 || share > 0.95) return

  const soft = snapToEdges(solid, rgb, width)
  const near = await sharp(solid, { raw: { width, height, channels: 1 } }).blur(2).extractChannel(0).raw().toBuffer()
  const rgba = Buffer.alloc(solid.length * 4)
  for (let i = 0; i < solid.length; i++) {
    rgb.copy(rgba, 4 * i, 3 * i, 3 * i + 3)
    const edge = near[i]! > 250 ? 1 : near[i]! < 5 ? 0 : (soft[i]! + near[i]!) / 510
    rgba[4 * i + 3] = 255 * clamp((edge - 0.45) / 0.3)
  }
  const cropped = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .trim({ background: '#0000', threshold: 1 }).png().toBuffer()
  return sharp(cropped).extend({ top: 12, bottom: 12, left: 12, right: 12, background: '#0000' })
    .webp({ quality: 90 }).toBuffer()
}
