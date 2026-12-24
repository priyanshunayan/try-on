// Usage: one-shot.mjs <person> <strict|mask> <garment ids>
// Comparison test: OpenAI draws the whole outfit in one image, with a close-up of the real face to copy.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
const [id, mode, ...garments] = process.argv.slice(2), dir = `data/people/${id}`
const f = JSON.parse(await readFile(`${dir}/face.json`)), z = Math.round(f.width * 2)
const jpeg = (img, size) => sharp(img).resize(size, size, { fit: 'inside' }).jpeg({ quality: 94 }).toBuffer()
const left = Math.max(0, Math.round(f.x - z / 2)), top = Math.max(0, Math.round(f.y - z / 2))
const close = await sharp(await sharp(`${dir}/base.png`).extract({ left, top, width: z, height: z }).toBuffer()).resize(768, 768).jpeg({ quality: 95 }).toBuffer()
const images = [await sharp(`${dir}/base.png`).png().toBuffer(), close, ...(await Promise.all(garments.map(g => jpeg(`data/garments/${g}.jpg`, 768))))]
const list = JSON.parse(await readFile('garments.json')), names = garments.map((g, i) => `image ${i + 3}: ${list.find(x => x.id === g).name}`).join(', ')
const prompt = `Edit image 1. Change only the clothes: dress the person in exactly these garments and nothing else (${names}). Outer layers are worn open. Keep the white sneakers. Do not add any garment, accessory or object that is not listed. Ignore any people in the garment images. Match each garment's colour, pattern and length exactly.
FACE LOCK: the face, ears and hair must be a pixel-faithful copy of image 1, shown enlarged in image 2. The only change allowed to the face is its position or overall size, with proportions unchanged. Do not add, remove, sharpen, smooth, relight, recolour or beautify anything. Same eyebrows, eyes, nose, lips, skin marks, wrinkles, facial hair, glasses, earrings, expression, head tilt and skin tone.
Keep the same body shape, pose, framing and background as image 1.`
// Opaque areas of the mask should be left alone. OpenAI treats this as guidance, not a guarantee.
const [W, H] = [1024, 1536], hole = Buffer.alloc(W * H * 4)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hole[4 * (y * W + x) + 3] = ((x - f.x) / (f.width * 0.62)) ** 2 + ((y - f.y) / (f.width * 0.85)) ** 2 < 1 ? 255 : 0
const mask = mode === 'mask' ? { mask: { image_url: `data:image/png;base64,${(await sharp(hole, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()).toString('base64')}` } } : {}
const started = Date.now()
const res = await fetch('https://api.openai.com/v1/images/edits', {
  method: 'POST', headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
  body: JSON.stringify({ model: 'gpt-image-2.6-flare', quality: 'low', size: '1024x1536', output_format: 'png', prompt, ...mask, images: images.map((b, i) => ({ image_url: `data:image/${i ? 'jpeg' : 'png'};base64,${b.toString('base64')}` })) }), signal: AbortSignal.timeout(100_000),
})
const body = await res.json()
if (!res.ok) throw new Error(body.error?.message)
await mkdir('data/one-shot', { recursive: true })
await writeFile(`data/one-shot/${id}-${mode}.png`, Buffer.from(body.data[0].b64_json, 'base64'))
const u = body.usage, usd = u.input_tokens_details.text_tokens * 5e-6 + u.input_tokens_details.image_tokens * 8e-6 + u.output_tokens * 30e-6
await writeFile(`data/one-shot/${id}-${mode}.json`, JSON.stringify({ name: `one-shot-${id}-${mode}`, usd, usage: u }))
console.log(`${id} ${mode} $${usd.toFixed(3)} ${((Date.now() - started) / 1000).toFixed(0)}s`)
