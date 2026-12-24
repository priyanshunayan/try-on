import type { AiConfig, Stylist } from '../contracts.ts'
import { parsePicks, rankInstructions, rankRequest } from './rank.ts'
import { imageUrl, parseItems, readInstructions, readSchema } from './read.ts'
import { candidates, judge } from './rules.ts'

// Estimated USD per million tokens for gpt-6-luna.
const INPUT_USD_PER_MILLION = 0.10
const OUTPUT_USD_PER_MILLION = 0.50

async function request(config: AiConfig, kind: 'read' | 'style', instructions: string, input: unknown, schema: object) {
  if (!config.apiKey) throw new Error('The stylist is unavailable.')
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model: 'gpt-6-luna', store: false, reasoning: { effort: 'low' },
        instructions, input, text: { format: { type: 'json_schema', name: kind, strict: true, schema } },
      }),
    })
    if (!response.ok) throw new Error()
    const { output, status, usage } = await response.json()
    if (usage && Number.isSafeInteger(usage.input_tokens) && usage.input_tokens >= 0
      && Number.isSafeInteger(usage.output_tokens) && usage.output_tokens >= 0) {
      config.onSpend(kind, (usage.input_tokens * INPUT_USD_PER_MILLION
        + usage.output_tokens * OUTPUT_USD_PER_MILLION) / 1_000_000)
    }
    if (status && status !== 'completed') throw new Error()
    const message = output.find((part: { type: string }) => part.type === 'message')
    const content = message.content[0]
    if (content.type !== 'output_text' || message.content.length !== 1) throw new Error()
    return JSON.parse(content.text) as unknown
  } catch {
    // Provider errors and JSON parse errors can include parts of the request or response.
    throw new Error('The stylist is unavailable. Please try again.')
  }
}

export function createStylist(config: AiConfig): Stylist {
  return {
    async readItems(image, many) {
      const input = [{ role: 'user', content: [{ type: 'input_image', image_url: imageUrl(image), detail: 'high' }] }]
      return parseItems(await request(config, 'read', readInstructions(many), input, readSchema(many)), many)
    },
    async suggest(input) {
      const options = candidates(input)
      const limit = Math.min(options.length, input.count)
      if (limit <= 0) return []
      const fallback = options.slice(0, limit)
      if (input.rulesOnly) return fallback
      try {
        const { input: data, schema } = rankRequest(input, options, limit)
        const result = await request(config, 'style', rankInstructions, data, schema)
        return parsePicks(result, options, limit) ?? fallback
      } catch {
        return fallback
      }
    },
    judge,
  }
}
