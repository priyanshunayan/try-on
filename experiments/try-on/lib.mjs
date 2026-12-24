// Shared by the other scripts: image size, clothing segmentation and the jacket colour key.
import { AutoModel, AutoProcessor, RawImage, env } from '@huggingface/transformers'
import sharp from 'sharp'

export const W = 1024, H = 1536
env.cacheDir = 'data/models'
export const LABEL = { hat: 1, hair: 2, sunglasses: 3, upper: 4, skirt: 5, pants: 6, dress: 7, belt: 8, shoeL: 9, shoeR: 10, face: 11, legL: 12, legR: 13, armL: 14, armR: 15, bag: 16, scarf: 17 }
export const FIXED = [LABEL.hair, LABEL.face, LABEL.sunglasses]

const id = 'Xenova/segformer_b2_clothes'
const processor = await AutoProcessor.from_pretrained(id)
const model = await AutoModel.from_pretrained(id, { dtype: 'fp32' })

export const load = async file => (await sharp(file).resize(W, H, { fit: 'cover' }).removeAlpha().raw().toBuffer())

export async function segment(rgb) {
  const inputs = await processor(new RawImage(new Uint8ClampedArray(rgb), W, H, 3))
  const { logits } = await model(inputs)
  const [, classes, h, w] = logits.dims
  return { data: logits.data, classes, h, w }
}
// Smooth 0..1 probability that each pixel belongs to any of the given labels.
export async function probability(seg, labels) {
  const n = seg.w * seg.h, small = Buffer.alloc(n)
  for (let i = 0; i < n; i++) {
    let max = -Infinity
    for (let c = 0; c < seg.classes; c++) max = Math.max(max, seg.data[c * n + i])
    let total = 0, wanted = 0
    for (let c = 0; c < seg.classes; c++) { const e = Math.exp(seg.data[c * n + i] - max); total += e; if (labels.includes(c)) wanted += e }
    small[i] = Math.round(255 * wanted / total)
  }
  return sharp(small, { raw: { width: seg.w, height: seg.h, channels: 1 } }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).extractChannel(0).raw().toBuffer()
}


// Jackets are rendered over a T-shirt in a colour the jacket does not contain.
export async function keyColour(garmentFile) {
  const rgb = await sharp(garmentFile).resize(200, 200, { fit: 'cover' }).removeAlpha().raw().toBuffer()
  let pinkish = 0
  for (let i = 0; i < rgb.length; i += 3) if (keyStrength('magenta', rgb[i], rgb[i + 1], rgb[i + 2]) > 0.08) pinkish++
  return pinkish / (rgb.length / 3) > 0.08 ? 'green' : 'magenta'
}
export const keyStrength = (key, r, g, b) => (key === 'green' ? g - Math.max(r, b) : Math.min(r, b) - g) / Math.max(r, g, b, 1)
