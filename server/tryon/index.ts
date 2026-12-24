import { UserFacingError, type AiConfig, type TryOn } from '../contracts.ts'
import { pixels } from './cpu.ts'
import { edit } from './image-api.ts'
import { BASE_PROMPT, garmentPrompt, ironPrompt } from './prompts.ts'

export function createTryOn(config: AiConfig & { modelDir: string }): TryOn {
  const { modelDir } = config
  return {
    async prepareBase(photo) {
      const person = await pixels('photo', { modelDir, photo })
      const reference = await edit(config, 'base', [person], BASE_PROMPT)
      const prepared = await pixels('base', { modelDir, reference })
      return { ...prepared, reference }
    },
    async prepareLayer({ reference, meta, garment, item }) {
      const slot = item.category
      if (slot === 'bag' || slot === 'accessory') throw new UserFacingError('Bags and accessories appear beside your outfit.')
      const { key, images } = await pixels('garment', { reference, garment, slot })
      const image = await edit(config, 'layer', images, garmentPrompt(slot, key))
      return pixels('layer', { modelDir, reference, meta, image, slot, key })
    },
    cutOut: (photo, category) => pixels('item', { modelDir, photo, category }),
    async iron(photo, { name, category }) {
      const input = await pixels('shrink', { photo })
      const ironed = await edit(config, 'iron', [input], ironPrompt(name, category))
      return pixels('item', { modelDir, photo: ironed, category, plain: true })
    },
  }
}
