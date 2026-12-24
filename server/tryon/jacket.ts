import sharp from 'sharp'
import { clamp, largestArea, snapToEdges } from './pixels.ts'
import { keyStrength, type Key } from './prompts.ts'
import { H, L, MONO, probability, RGBA, W, type Segmentation } from './segment.ts'

async function shirtMask(render: Buffer, colour: Key) {
  const strength = (i: number) => keyStrength(colour, render[3 * i]!, render[3 * i + 1]!, render[3 * i + 2]!)
  const key = Buffer.alloc(W * H)
  for (let i = 0; i < key.length; i++) key[i] = 255 * clamp((strength(i) - 0.1) / 0.15)

  // Only the shirt forms one large area. Keep similarly coloured details on the jacket.
  const shirt = await sharp(largestArea(key, W), { raw: MONO }).blur(3).extractChannel(0).raw().toBuffer()
  for (let i = 0; i < key.length; i++) {
    if (shirt[i]! < 10 && strength(i) < 0.55) key[i] = 0
  }
  return key
}

export async function removeShirt(render: Buffer, alpha: Buffer, colour: Key) {
  const key = await shirtMask(render, colour)
  const wide = await sharp(key, { raw: MONO }).median(5).blur(2.2).extractChannel(0).raw().toBuffer()
  const glow = await sharp(key, { raw: MONO }).blur(8).extractChannel(0).raw().toBuffer()
  for (let i = 0; i < key.length; i++) {
    alpha[i] = alpha[i]! * (1 - clamp((wide[i]! / 255 - 0.08) / 0.3))
    if (glow[i]! <= 4) continue
    const r = render[3 * i]!, g = render[3 * i + 1]!, b = render[3 * i + 2]!
    if (colour === 'green') {
      render[3 * i + 1] = Math.min(g, Math.max(r, b) * 1.05)
    } else if (Math.min(r, b) > g) {
      render[3 * i] = Math.min(r, g * 1.05)
      render[3 * i + 2] = Math.min(b, g * 1.05)
    }
  }
}

export async function addShadow(rgba: Buffer, head: Buffer, background: Buffer) {
  const solid = Buffer.alloc(W * H)
  for (let i = 0; i < solid.length; i++) solid[i] = rgba[4 * i + 3]!
  const soft = await sharp(solid, { raw: MONO }).blur(11).extractChannel(0).raw().toBuffer()
  for (let i = 6 * W; i < solid.length; i++) {
    const a = solid[i]! / 255
    const shade = 0.6 * soft[i - 6 * W]! / 255 * (1 - Math.min(1, background[i]! / 100))
      * (1 - Math.min(1, head[i]! / 100)) * (1 - a)
    const total = a + shade
    if (total > 0) {
      for (let c = 0; c < 3; c++) rgba[4 * i + c] = rgba[4 * i + c]! * a / total
    }
    rgba[4 * i + 3] = 255 * total
  }
}

function jacketHem(rgba: Buffer, upper: Buffer) {
  let hem = 0
  for (let y = 0; y < H; y++) {
    let n = 0
    for (let i = y * W; i < (y + 1) * W; i++) {
      if (rgba[4 * i + 3]! > 200 && upper[i]! > 128) n++
    }
    if (n > 60) hem = y
  }
  return hem
}

export async function jacketClip(rgba: Buffer, render: Buffer, seg: Segmentation, background: Buffer) {
  const hem = jacketHem(rgba, await probability(seg, [L.upper, L.dress]))
  const outside = snapToEdges(background, render, W)
  const clip = Buffer.alloc(W * H * 4)
  // Stop clipping above the hem so a skirt can flare out below the jacket.
  for (let i = 0; i < outside.length; i++) {
    clip[4 * i + 3] = Math.floor(i / W) > hem - 12 ? 255 : 255 * clamp((0.35 - outside[i]! / 255) / 0.2)
  }
  return sharp(clip, { raw: RGBA }).webp({ alphaQuality: 90 }).toBuffer()
}
