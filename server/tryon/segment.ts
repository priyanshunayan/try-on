import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

export const W = 1024
export const H = 1536
export const RGB = { width: W, height: H, channels: 3 } as const
export const MONO = { width: W, height: H, channels: 1 } as const
export const RGBA = { width: W, height: H, channels: 4 } as const

export const L = {
  background: 0, hat: 1, hair: 2, sunglasses: 3, upper: 4, skirt: 5, pants: 6,
  dress: 7, belt: 8, shoeL: 9, shoeR: 10, face: 11, legL: 12, legR: 13,
  armL: 14, armR: 15, bag: 16, scarf: 17,
}
export const FIXED = [L.hair, L.face, L.sunglasses]

export function load(image: Buffer) {
  return sharp(image).resize(W, H, { fit: 'cover' }).removeAlpha().raw().toBuffer()
}

async function loadModel(modelDir: string) {
  const { AutoModel, AutoProcessor, RawImage, env } = await import('@huggingface/transformers')
  const id = 'Xenova/segformer_b2_clothes'
  const processor = await AutoProcessor.from_pretrained(id, { cache_dir: modelDir })
  // FileCache opens a second 112 MB stream even when ONNX only needs the path.
  // On a cold start leave downloading and atomic cache writes to Transformers.
  const directory = resolve(modelDir, id)
  const weights = resolve(directory, 'onnx/model.onnx')
  if (existsSync(weights) && existsSync(resolve(directory, 'config.json'))) {
    env.localModelPath = resolve(modelDir)
    env.useCustomCache = true
    env.customCache = {
      match: async name => name.endsWith('/onnx/model.onnx') ? weights : undefined,
      put: async () => {},
    }
  }
  const model = await AutoModel.from_pretrained(id, {
    cache_dir: modelDir, dtype: 'fp32',
    session_options: { intraOpNumThreads: 2, enableCpuMemArena: false, enableMemPattern: false },
  })
  return { processor, model, RawImage }
}

let loading: ReturnType<typeof loadModel> | undefined

export type Segmentation = { data: Float32Array; classes: number; h: number; w: number }

export async function segment(modelDir: string, rgb: Buffer, width = W, height = H): Promise<Segmentation> {
  loading ??= loadModel(modelDir).catch(error => {
    loading = undefined
    throw error
  })
  const { processor, model, RawImage } = await loading
  const inputs = await processor(new RawImage(new Uint8ClampedArray(rgb.buffer, rgb.byteOffset, rgb.byteLength), width, height, 3))
  global.gc?.()
  const { logits } = await model(inputs)
  const [, classes, h, w] = logits.dims
  return { data: logits.data, classes, h, w }
}

// Sum softmax probabilities on the model's grid before interpolating to image size.
export async function probability(seg: Segmentation, labels: number[], width = W, height = H) {
  const n = seg.w * seg.h
  const small = Buffer.alloc(n)
  for (let i = 0; i < n; i++) {
    let max = -Infinity
    for (let c = 0; c < seg.classes; c++) max = Math.max(max, seg.data[c * n + i]!)
    let total = 0, wanted = 0
    for (let c = 0; c < seg.classes; c++) {
      const e = Math.exp(seg.data[c * n + i]! - max)
      total += e
      if (labels.includes(c)) wanted += e
    }
    small[i] = Math.round(255 * wanted / total)
  }
  return sharp(small, { raw: { width: seg.w, height: seg.h, channels: 1 } })
    .resize(width, height, { fit: 'fill', kernel: 'cubic' }).extractChannel(0).raw().toBuffer()
}
