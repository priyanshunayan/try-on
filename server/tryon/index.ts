import type { AiConfig, TryOn } from '../contracts.ts'

export function createTryOn(_config: AiConfig & { modelDir: string }): TryOn {
  throw new Error('Built in task 3')
}
