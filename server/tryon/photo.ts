import sharp from 'sharp'
import { UserFacingError } from '../contracts.ts'
import { regions } from './pixels.ts'
import { H, L, probability, segment, W } from './segment.ts'

type Size = { width: number; height: number }
type Bounds = Size & { left: number; top: number; area: number }

function bounds(mask: Buffer, width: number) {
  const boxes: Bounds[] = []
  for (const pixels of regions(mask, width)) {
    if (pixels.length < 8) continue
    let left = width, right = 0, top = mask.length, bottom = 0
    for (const i of pixels) {
      const x = i % width, y = Math.floor(i / width)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    boxes.push({ left, top, width: right - left + 1, height: bottom - top + 1, area: pixels.length })
  }
  return boxes.sort((a, b) => b.area - a.area)
}

const wholeBody = 'Use a photo that shows your whole body, from your head to your feet.'

export function checkPerson(person: Buffer, faces: Buffer, shoes: Buffer, size: Size, originalWidth: number) {
  const [body, ...others] = bounds(person, size.width)
  const [face, ...rest] = bounds(faces, size.width)
  if (!body || !face) throw new UserFacingError('Face the camera and make sure your whole body is in the photo.')

  // A neck or a gap behind sunglasses can split a single face into two regions.
  const secondFace = rest.some(f => f.area > face.area * 0.12 &&
    (f.left + f.width <= face.left || f.left >= face.left + face.width ||
      f.top > face.top + face.height + face.width))
  const secondBody = others.some(b => b.area > body.area * 0.2 && b.height > body.height * 0.55)
  if (secondFace || secondBody) throw new UserFacingError('Use a photo with just you in it.')

  if (Math.round(face.width * originalWidth / size.width) < 60) {
    throw new UserFacingError('Your face is too small in this photo. Use one taken closer, with your whole body in it.')
  }

  const bottom = body.top + body.height
  const croppedHead = body.top === 0 && face.top < face.width * 0.1
  const short = bottom - face.top < 4.5 * face.width
  // A shoe can touch the frame. Missing shoe labels alone say little about bare feet or long hems.
  const visibleShoe = bounds(shoes, size.width).some(b => b.top + b.height > bottom - body.height * 0.15)
  if (croppedHead || short || (!visibleShoe && bottom >= size.height - 1)) {
    throw new UserFacingError(wholeBody)
  }
  return body
}

export function cropAround(body: Size & { left: number; top: number }, probe: Size, original: Size) {
  const sx = original.width / probe.width, sy = original.height / probe.height
  const desired = Math.max(body.height * sy, body.width * sx * 1.5) * 1.12
  const width = Math.min(original.width, Math.ceil(desired / 1.5))
  const height = Math.min(original.height, Math.ceil(desired))
  const left = Math.round((body.left + body.width / 2) * sx - width / 2)
  const top = Math.round((body.top + body.height / 2) * sy - height / 2)
  return {
    left: Math.max(0, Math.min(original.width - width, left)),
    top: Math.max(0, Math.min(original.height - height, top)), width, height,
  }
}

export async function personJpeg(modelDir: string, photo: Buffer) {
  const original = (await sharp(photo).metadata()).autoOrient
  const { data, info } = await sharp(photo).autoOrient().resize(W, H, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const seg = await segment(modelDir, data, info.width, info.height)
  const mask = (labels: number[]) => probability(seg, labels, info.width, info.height)
  const person = await mask([L.background])
  for (let i = 0; i < person.length; i++) person[i] = 255 - person[i]!
  const faces = await mask([L.face, L.sunglasses])
  const shoes = await mask([L.shoeL, L.shoeR])
  const body = checkPerson(person, faces, shoes, info, original.width)
  const crop = cropAround(body, info, original)
  return sharp(photo).autoOrient().extract(crop).resize(W, H, { fit: 'inside', kernel: 'lanczos3' })
    .jpeg({ quality: 95 }).toBuffer()
}
