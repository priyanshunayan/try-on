import { opinion } from '../../shared/style.ts'
import type { AiConfig, SpendKind, Stylist } from '../contracts.ts'
import { imageUrl, parseItems, readInstructions, readSchema } from './read.ts'
import { candidates, judge, closestOccasion } from './rules.ts'
import { closetContent, opinionInstructions, opinionSchema, outfitInstructions, outfitSchema, parseOutfits,
  validReason, verdictInstructions, verdictSchema } from './stylist.ts'

// USD per million tokens. Sol has the better taste. Luna is enough to read a photo or judge one outfit.
const prices = { 'gpt-6-luna': { input: 0.10, output: 0.50 }, 'gpt-6.2-sol': { input: 2, output: 10 } }

type Ask = { model: keyof typeof prices; kind: SpendKind; instructions: string; input: unknown; schema: object }

async function request(config: AiConfig, { model, kind, instructions, input, schema }: Ask) {
  if (!config.apiKey) throw new Error('The stylist is unavailable.')
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        model, store: false, reasoning: { effort: 'low' },
        instructions, input, text: { format: { type: 'json_schema', name: kind, strict: true, schema } },
      }),
    })
    if (!response.ok) throw new Error()
    const { output, status, usage } = await response.json()
    if (usage && Number.isSafeInteger(usage.input_tokens) && usage.input_tokens >= 0
      && Number.isSafeInteger(usage.output_tokens) && usage.output_tokens >= 0) {
      config.onSpend(kind, (usage.input_tokens * prices[model].input
        + usage.output_tokens * prices[model].output) / 1_000_000)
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
    async readItems(photo, many) {
      const input = [{ role: 'user', content: [{ type: 'input_image', image_url: imageUrl(photo), detail: 'high' }] }]
      return parseItems(await request(config, {
        model: 'gpt-6-luna', kind: 'read', instructions: readInstructions(many), input, schema: readSchema(many),
      }), many)
    },
    async suggest(input, pictures) {
      const { items, occasion, count, mustInclude, avoid } = input
      const ruled = candidates(input).slice(0, count)
      if (!pictures || !ruled.length) return ruled
      const number = (id: string) => items.findIndex(i => i.id === id) + 1
      const worn = avoid?.map(ids => ids.map(number).filter(Boolean).join(' + '))
      const task = [
        `Occasion: ${occasion}. Give up to ${count} outfits.`,
        mustInclude && `Every outfit must include item ${number(mustInclude)}.`,
        worn?.length && `Worn in the last days, so don't repeat: ${worn.join('; ')}.`,
      ].filter(Boolean).join(' ')
      const result = await request(config, {
        model: 'gpt-6.2-sol', kind: 'style', instructions: outfitInstructions, schema: outfitSchema,
        input: closetContent(task, items, await pictures()),
      })
      const outfits = parseOutfits(result, items, { occasion, include: mustInclude, avoid }).slice(0, count)
      if (!outfits.length) throw new Error('The stylist gave no usable outfits.')
      return outfits
    },
    async judge(candidate, closet, pictures) {
      const owned = closet.filter(item => item.id !== candidate.id)
      if (!pictures || !owned.length) return judge(candidate, owned)
      const items = [candidate, ...owned]
      const result = await request(config, {
        model: 'gpt-6.2-sol', kind: 'style', instructions: verdictInstructions, schema: verdictSchema,
        input: closetContent('Should they buy item 1? Give up to 8 outfits.', items, await pictures(), candidate.id),
      })
      const outfits = parseOutfits(result, items, { occasion: closestOccasion[candidate.formality], include: candidate.id })
        .filter(outfit => outfit.itemIds.length > 1)
      const { similar, buy, reason } = result as { similar: number[]; buy: boolean; reason: unknown }
      const similarIds = [...new Set(similar)].map(n => items[n - 1])
        .filter(item => item !== undefined && item !== candidate && item.category === candidate.category).map(item => item!.id)
      // An answer that contradicts itself is worse than our own plain one.
      if (typeof buy !== 'boolean' || !validReason(reason) || (buy && !outfits.length)) throw new Error('The stylist gave no usable verdict.')
      return { outfits, similarIds, buy, reason: reason.trim() }
    },
    async opinion(clothes, occasion, pictures) {
      if (!pictures) return opinion(clothes, occasion)
      const { reason } = await request(config, {
        model: 'gpt-6-luna', kind: 'style', instructions: opinionInstructions, schema: opinionSchema,
        input: closetContent(`Occasion: ${occasion}.`, clothes, await pictures()),
      }) as { reason: unknown }
      return validReason(reason) ? reason.trim() : opinion(clothes, occasion)
    },
  }
}
