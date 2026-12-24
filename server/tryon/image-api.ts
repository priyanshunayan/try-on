import { UserFacingError, type AiConfig } from '../contracts.ts'

const PER_TOKEN = { text: 5e-6, image: 8e-6, output: 30e-6 }
const POLICY_CODES = new Set(['moderation_blocked', 'content_policy_violation', 'safety_violations', 'safety_violation'])

function isRefusal(error?: { code?: string; type?: string; message?: string }) {
  if (!error) return false
  if (POLICY_CODES.has(error.code ?? '') || POLICY_CODES.has(error.type ?? '')) return true
  return /rejected by (?:our |the )?safety system|violates (?:our |the )?content polic/i.test(error.message ?? '')
}

export async function edit(config: AiConfig, kind: 'base' | 'layer' | 'iron', images: Buffer[], prompt: string) {
  const response = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-image-2.6-flare', quality: 'low', size: kind === 'iron' ? '1024x1024' : '1024x1536',
      output_format: 'png', background: 'opaque', prompt,
      images: images.map(image => ({ image_url: `data:image/jpeg;base64,${image.toString('base64')}` })),
    }),
    signal: AbortSignal.timeout(180_000),
  })
  // Never include the response body in an error. It may echo the input.
  const body = await response.json().catch(() => {
    throw new Error(`Unreadable image edit response (HTTP ${response.status})`)
  })
  if (!response.ok || body.error) {
    if (isRefusal(body.error)) {
      throw new UserFacingError(kind === 'base'
        ? 'We couldn’t use this photo. Try another one that shows your whole body.'
        : 'We couldn’t use this photo. Try a photo of just the item.')
    }
    throw new Error(`Image edit failed (HTTP ${response.status})`)
  }

  const { input_tokens_details, output_tokens } = body.usage
  const usd = input_tokens_details.text_tokens * PER_TOKEN.text
    + input_tokens_details.image_tokens * PER_TOKEN.image + output_tokens * PER_TOKEN.output
  if (!Number.isFinite(usd)) throw new Error('Missing image edit usage')
  config.onSpend(kind, usd)
  return Buffer.from(body.data[0].b64_json, 'base64')
}
