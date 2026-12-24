// Makes one clean base photo, then one render per garment. Every result is cached
// by its inputs, so re-running never pays twice for the same image.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { keyColour } from './lib.mjs'

const MODEL = process.env.TRYON_MODEL ?? 'gpt-image-2.6-flare'
const QUALITY = process.env.TRYON_QUALITY ?? 'low'
const CAP_USD = Number(process.env.TRYON_CAP_USD ?? 2)
const RESERVE_USD = 0.1 // assumed worst case for one call, checked before it is made
const PER_TOKEN = { text: 5e-6, image: 8e-6, output: 30e-6 }
const DIR = process.env.TRYON_DIR ?? 'data' // one folder per person
const planOnly = process.argv.includes('--plan')
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',')

const FACE_LOCK = 'FACE LOCK: the face, ears and hair must be a faithful copy of the first image. The only change allowed to the face is its position or overall size, with proportions unchanged. Do not add, remove, sharpen, smooth, relight, recolour or beautify anything. Same eyebrows, eyes, nose, lips, skin marks, wrinkles, facial hair and its colour, glasses, earrings, expression, head tilt and skin tone.'
const KEEP = FACE_LOCK + ' Keep the same body shape and pose. Keep the camera angle, framing, scale and position in the frame exactly the same.'
// Everyone gets the same neutral stance. It suits an outfit photo, and arms clear of the body cut out
// cleanly. The head keeps its original angle so the face can be copied as it is.
const BASE_PROMPT = `Edit this photo into a full-body outfit photo of the same person. ${FACE_LOCK} Keep the same age, height, weight, build and body proportions. Do not slim, flatter or retouch the person. Change only the body pose: standing upright and relaxed, shoulders level, weight on both feet, feet hip-width apart, legs straight, arms hanging naturally at the sides with a small visible gap between each arm and the body, hands open and empty. Long hair falls behind the shoulders. Eye-level camera, centred, whole body from head to shoes in frame with a small margin. Plain, evenly lit light grey studio background. Remove bags, straps and anything held. Dress the person in a plain fitted mid-grey short-sleeve T-shirt, plain slim light-grey trousers and plain white sneakers. Photorealistic, natural skin.`
const WEAR = {
  top: 'Replace only the T-shirt with the top in the second image, worn untucked, with natural folds.',
  bottom: 'Replace only the trousers with the garment in the second image, at its true length, with natural folds.',
  dress: 'Replace the T-shirt and trousers with the dress in the second image, at its true length, with bare legs below.',
  shoes: 'Replace only the shoes with the shoes in the second image, worn as a pair.',
}
const KEY = { magenta: 'vivid magenta (#ff00c8)', green: 'vivid green (#00e000)' }
// The bright T-shirt is a colour key: layers.mjs removes it so any top can sit under the jacket.
const jacketWear = key => `Add the jacket, coat or cardigan in the second image, worn open. Change the T-shirt to a flat, solid, ${KEY[key]} T-shirt, clearly visible in the opening. Do not let its colour reflect onto the jacket or skin.`
const garmentPrompt = async ({ slot, wear, file }) => `The first image is a photo of a person. ${wear ?? (slot === 'jacket' ? jacketWear(await keyColour(`data/garments/${file}`)) : WEAR[slot])} Use only that garment from the second image and ignore any person or other clothes in it. Match its colour, pattern, collar, buttons and pockets exactly. ${KEEP} Do not add any garment, accessory or object. Change nothing else: the other clothes, shoes, hands and background stay identical.`

await mkdir('data/renders', { recursive: true })
const ledgerFile = 'data/spend.json'
const ledger = existsSync(ledgerFile) ? JSON.parse(await readFile(ledgerFile)) : []
let inFlight = 0
const spent = () => ledger.reduce((sum, e) => sum + e.usd, 0)

async function edit(name, images, prompt) {
  const hash = createHash('sha256').update(JSON.stringify([MODEL, QUALITY, prompt]))
  images.forEach(i => hash.update(i))
  const file = `data/renders/${name}-${hash.digest('hex').slice(0, 10)}.png`
  if (existsSync(file)) return console.log(`cached  ${name}`), file
  if (planOnly) return console.log(`would call ${name}`), null
  if (spent() + (inFlight + 1) * RESERVE_USD > CAP_USD) throw new Error(`Stopped before "${name}": $${spent().toFixed(3)} spent, cap is $${CAP_USD}.`)

  inFlight++
  const started = Date.now()
  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, quality: QUALITY, size: '1024x1536', output_format: 'png', background: 'opaque', prompt,
      images: images.map(b => ({ image_url: `data:image/jpeg;base64,${b.toString('base64')}` })),
    }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = await res.json()
  inFlight--
  if (!res.ok) throw new Error(`${name}: ${res.status} ${body.error?.code ?? ''} ${body.error?.message ?? ''}`)
  const u = body.usage
  const usd = u.input_tokens_details.text_tokens * PER_TOKEN.text + u.input_tokens_details.image_tokens * PER_TOKEN.image + u.output_tokens * PER_TOKEN.output
  if (existsSync(ledgerFile)) ledger.splice(0, ledger.length, ...JSON.parse(await readFile(ledgerFile)))
  ledger.push({ name, model: MODEL, quality: QUALITY, usd, seconds: (Date.now() - started) / 1000, usage: u })
  await writeFile(ledgerFile, JSON.stringify(ledger, null, 2))
  await writeFile(file, Buffer.from(body.data[0].b64_json, 'base64'))
  console.log(`made    ${name}  $${usd.toFixed(4)}  ${ledger.at(-1).seconds.toFixed(0)}s`)
  return file
}

if (!planOnly && !process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is missing from .env')
const jpeg = (input, max) => sharp(input).rotate().resize(max, max, { fit: 'inside' }).flatten({ background: '#fff' }).jpeg({ quality: 92 }).toBuffer()

const crop = existsSync(`${DIR}/crop.json`) ? JSON.parse(await readFile(`${DIR}/crop.json`)) : null
const person = await (crop ? sharp(`${DIR}/person.jpg`).rotate().extract(crop).toBuffer() : readFile(`${DIR}/person.jpg`))
const aiBase = await edit('base', [await sharp(person).resize(1024, 1536, { fit: 'inside', kernel: 'lanczos3' }).jpeg({ quality: 95 }).toBuffer()], BASE_PROMPT)
if (process.argv.includes('--base-only')) { await writeFile(`${DIR}/ai-base.json`, JSON.stringify(aiBase)); process.exit() }
const base = existsSync(`${DIR}/base.png`) ? `${DIR}/base.png` : aiBase // optional: face.mjs makes base.png

const garments = JSON.parse(await readFile('garments.json')).filter(g => !only || only.includes(g.id))
const renders = {}
const queue = [...garments]
await Promise.all([1, 2, 3].map(async () => {
  for (let g; (g = queue.shift());) {
    const inputs = [base ? await jpeg(base, 1536) : Buffer.alloc(0), await jpeg(`data/garments/${g.file}`, 768)]
    renders[g.id] = await edit(g.id, inputs, await garmentPrompt(g))
  }
}))
if (!planOnly) {
  await writeFile(`${DIR}/run.json`, JSON.stringify({ base, renders: Object.fromEntries(garments.map(g => [g.id, { ...g, render: renders[g.id] }])) }, null, 2))
  console.log(`Total spent so far: $${spent().toFixed(3)} of $${CAP_USD}`)
}
