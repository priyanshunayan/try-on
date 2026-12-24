import sharp from 'sharp'
import { afterEach, expect, it, vi } from 'vitest'
import { WEARABLE } from '../../shared/types.ts'
import { UserFacingError } from '../contracts.ts'
import { edit } from './image-api.ts'
import { BASE_PROMPT, garmentPrompt, keyColour } from './prompts.ts'

afterEach(() => vi.unstubAllGlobals())

it('keeps face instructions identical for the base and every wearable slot', () => {
  const lock = BASE_PROMPT.match(/FACE LOCK: .*?skin tone\./)?.[0]
  expect(lock).toContain('Do not add, remove, sharpen, smooth, relight, recolour or beautify')
  for (const slot of WEARABLE) expect(garmentPrompt(slot)).toContain(lock)
  expect(garmentPrompt('top')).toContain('worn untucked')
  expect(garmentPrompt('bottom')).toContain('Replace only the trousers')
  expect(garmentPrompt('shoes')).toContain('worn as a pair')
  expect(garmentPrompt('dress')).toContain('Replace the T-shirt and trousers')
})

it('uses a green shirt behind a pink jacket and magenta behind a neutral one', async () => {
  const swatch = (background: string) => sharp({ create: { width: 8, height: 8, channels: 3, background } })
    .png().toBuffer()
  const pink = await keyColour(await swatch('#ff87ce'))
  const grey = await keyColour(await swatch('#808080'))
  expect(garmentPrompt('jacket', pink)).toContain('vivid green (#00e000)')
  expect(garmentPrompt('jacket', grey)).toContain('vivid magenta (#ff00c8)')
})

it.each(['moderation_blocked', 'content_policy_violation'])('turns %s into a useful refusal', async code => {
  vi.stubGlobal('fetch', async () => Response.json({ error: { code, message: 'provider detail' } }, { status: 400 }))
  const onSpend = vi.fn()
  const task = edit({ apiKey: 'fake', onSpend }, 'base', [], BASE_PROMPT)
  await expect(task).rejects.toBeInstanceOf(UserFacingError)
  await expect(task).rejects.toThrow('Try another one that shows your whole body.')
  expect(onSpend).not.toHaveBeenCalled()
})

it('gives item-specific advice for a safety rejection without an error code', async () => {
  const error = { message: 'Your request was rejected by the safety system.' }
  vi.stubGlobal('fetch', async () => Response.json({ error }, { status: 400 }))
  const task = edit({ apiKey: 'fake', onSpend: vi.fn() }, 'layer', [], garmentPrompt('top'))
  await expect(task).rejects.toBeInstanceOf(UserFacingError)
  await expect(task).rejects.toThrow('Try a photo of just the item.')
})

it('keeps non-policy failures retryable and omits provider details', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ error: { code: 'rate_limit_exceeded', message: 'private' } }, { status: 429 }))
  const task = edit({ apiKey: 'fake', onSpend: vi.fn() }, 'layer', [], garmentPrompt('top'))
  await expect(task).rejects.not.toBeInstanceOf(UserFacingError)
  await expect(task).rejects.toThrow(/^Image edit failed \(HTTP 429\)$/)
})

it.each(['base', 'layer'] as const)('sends the render settings and charges %s by token type', async kind => {
  const onSpend = vi.fn()
  const fake = vi.fn(async (_url: string, _request: RequestInit) => Response.json({
    data: [{ b64_json: 'YWJj' }],
    usage: { input_tokens_details: { text_tokens: 10, image_tokens: 20 }, output_tokens: 30 },
  }))
  vi.stubGlobal('fetch', fake)
  const images = [Buffer.from('first'), Buffer.from('second')]
  const png = await edit({ apiKey: 'fake', onSpend }, kind, images, 'test')
  const [url, request] = fake.mock.calls[0]!
  expect(url).toBe('https://api.openai.com/v1/images/edits')
  expect(request.method).toBe('POST')
  expect(JSON.parse(String(request.body))).toEqual({
    model: 'gpt-image-2.6-flare', quality: 'low', size: '1024x1536', output_format: 'png',
    background: 'opaque', prompt: 'test',
    images: [{ image_url: 'data:image/jpeg;base64,Zmlyc3Q=' }, { image_url: 'data:image/jpeg;base64,c2Vjb25k' }],
  })
  expect(png).toEqual(Buffer.from('abc'))
  expect(onSpend).toHaveBeenCalledExactlyOnceWith(kind, expect.closeTo(0.00111, 8))
})
