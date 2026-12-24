import sharp from 'sharp'
import { UserFacingError, type BaseMeta } from '../contracts.ts'
import { cutItem } from './item.ts'
import { cutBase, cutLayer } from './layers.ts'
import { personJpeg } from './photo.ts'
import { keyColour, type Key, type Slot } from './prompts.ts'
import type { Category } from '../../shared/types.ts'

sharp.cache(false)
sharp.concurrency(1)

function jpeg(image: Buffer, max: number) {
  return sharp(image).autoOrient().resize(max, max, { fit: 'inside' })
    .flatten({ background: '#fff' }).jpeg({ quality: 92 }).toBuffer()
}

type Garment = { reference: Buffer; garment: Buffer; slot: Slot }
type Render = { reference: Buffer; meta: BaseMeta; image: Buffer; slot: Slot; key?: Key }

const jobs = {
  photo: ({ modelDir, photo }: { modelDir: string; photo: Buffer }) => personJpeg(modelDir, photo),
  base: ({ modelDir, reference }: { modelDir: string; reference: Buffer }) => cutBase(modelDir, reference),
  async garment({ reference, garment, slot }: Garment) {
    const key = slot === 'jacket' ? await keyColour(garment) : undefined
    const images = [await jpeg(reference, 1536), await jpeg(garment, 768)]
    return { key, images }
  },
  layer: ({ modelDir, reference, meta, image, slot, key }: Render & { modelDir: string }) =>
    cutLayer(modelDir, reference, meta, image, slot, key),
  item: ({ modelDir, photo, category, plain }: { modelDir: string; photo: Buffer; category: Category; plain?: boolean }) =>
    cutItem(modelDir, photo, category, plain),
  shrink: ({ photo }: { photo: Buffer }) => jpeg(photo, 1024),
}

export type Jobs = typeof jobs

type Request = { [K in keyof Jobs]: { job: K; input: Parameters<Jobs[K]>[0] } }[keyof Jobs]

async function run(request: Request) {
  switch (request.job) {
    case 'photo': return jobs.photo(request.input)
    case 'base': return jobs.base(request.input)
    case 'garment': return jobs.garment(request.input)
    case 'layer': return jobs.layer(request.input)
    case 'item': return jobs.item(request.input)
    case 'shrink': return jobs.shrink(request.input)
  }
}

process.on('message', async (request: Request) => {
  try {
    global.gc?.()
    const result = await run(request)
    process.send!({ result })
  } catch (error) {
    if (error instanceof UserFacingError) process.send!({ problem: error.message })
    else process.send!({ error: error instanceof Error ? error : new Error('Image processing failed') })
  }
})
