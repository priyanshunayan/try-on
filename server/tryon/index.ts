import { UserFacingError, type AiConfig, type TryOn } from '../contracts.ts'
import { pixels } from './cpu.ts'
import { edit } from './image-api.ts'
import { BASE_PROMPT, garmentPrompt } from './prompts.ts'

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
      if (slot === 'bag') throw new UserFacingError('Bags appear beside your outfit.')
      const { key, images } = await pixels('garment', { reference, garment, slot })
      const image = await edit(config, 'layer', images, garmentPrompt(slot, key))
      return pixels('layer', { modelDir, reference, meta, image, slot, key })
    },
  }
}
