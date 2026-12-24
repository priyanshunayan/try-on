import { clamp } from './pixels.ts'
import { FIXED, H, L, probability, W, type Segmentation } from './segment.ts'

type Chin = { y: number; blend: number }

async function findChin(seg: Segmentation): Promise<Chin> {
  const face = await probability(seg, [L.face, L.sunglasses])
  let left = W, right = 0, top = H
  for (let i = 0; i < face.length; i++) {
    if (face[i]! <= 128) continue
    left = Math.min(left, i % W)
    right = Math.max(right, i % W)
    top = Math.min(top, Math.floor(i / W))
  }
  if (right <= left) throw new Error('No face found in the base render')
  return { y: top + 1.25 * (right - left), blend: 0.3 * (right - left) }
}

export async function baseMasks(seg: Segmentation, chin?: unknown, head?: Buffer) {
  return {
    chin: isChin(chin) ? chin : await findChin(seg),
    head: head ?? await probability(seg, FIXED),
    hair: await probability(seg, [L.hair]),
    shoes: await probability(seg, [L.shoeL, L.shoeR]),
    upper: await probability(seg, [L.upper]),
  }
}

function isChin(value: unknown): value is Chin {
  return !!value && typeof value === 'object' && 'y' in value && typeof value.y === 'number'
    && 'blend' in value && typeof value.blend === 'number' && value.blend > 0
}

export type BaseMasks = Awaited<ReturnType<typeof baseMasks>>

export function belowChin(i: number, chin: Chin) {
  return clamp((Math.floor(i / W) - chin.y + chin.blend) / chin.blend)
}
