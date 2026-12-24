// Automatic quality check. Each AI render shows what the garment should look like, so rebuild
// that picture from the layers and measure what differs. Flags bad cut-outs without a human.
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { keyColour, keyStrength } from './lib.mjs'
const DIR = process.argv[2] ?? 'data'
const W = 1024, H = 1536, LIMIT = 1, PATCH = 60
const { items } = JSON.parse(await readFile(`${DIR}/manifest.json`))
const layer = id => ({ input: `${DIR}/layers/${id}.webp` })
const raw = img => sharp(img).removeAlpha().blur(2).raw().toBuffer()
const tiles = []
let failed = 0
for (const g of items) {
  const ids = [g.slot === 'shoes' ? g.id : 'sneakers', ...(g.slot === 'dress' ? [g.id] : [g.slot === 'bottom' ? g.id : 'base-bottom', g.slot === 'top' ? g.id : 'base-top']), ...(g.slot === 'jacket' ? [g.id] : [])]
  const key = g.slot === 'jacket' ? await keyColour(`data/${g.photo}`) : null
  const built = await sharp(`${DIR}/layers/base.webp`).composite(ids.map(layer)).png().toBuffer()
  const target = `${DIR}/layers/${g.id}-target.webp`
  const [a, b] = await Promise.all([raw(built), raw(target)])
  const heat = Buffer.alloc(W * H * 3)
  let bad = 0
  const wrongMap = Buffer.alloc(W * H)
  for (let i = 0; i < W * H; i++) {
    const [R, G, B] = [b[3 * i], b[3 * i + 1], b[3 * i + 2]]
    const keyed = key && keyStrength(key, R, G, B) > 0.05
    const d = Math.max(Math.abs(a[3 * i] - R), Math.abs(a[3 * i + 1] - G), Math.abs(a[3 * i + 2] - B))
    const wrong = !keyed && d > 45
    if (wrong) { bad++; wrongMap[i] = 255 }
    for (let c = 0; c < 3; c++) heat[3 * i + c] = wrong ? (c ? 0 : 255) : a[3 * i + c]
  }
  // Thin edge differences are invisible; a solid patch is a hole or a missing piece.
  const solid = (await sharp(wrongMap, { raw: { width: W, height: H, channels: 1 } }).blur(7).extractChannel(0).raw().toBuffer()).reduce((n, v) => n + (v > 215), 0)
  const percent = (100 * bad) / (W * H), ok = percent <= LIMIT && solid <= PATCH
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${g.id.padEnd(9)} ${percent.toFixed(2)}% of the picture differs, solid patches ${solid}px`)
  const n = tiles.length / 2
  tiles.push({ input: await sharp(target).resize(240, 360).toBuffer(), left: 240 * n, top: 0 }, { input: await sharp(heat, { raw: { width: W, height: H, channels: 3 } }).resize(240, 360).png().toBuffer(), left: 240 * n, top: 364 })
}
await sharp({ create: { width: 120 * tiles.length, height: 724, channels: 3, background: '#fff' } }).composite(tiles).jpeg({ quality: 88 }).toFile(`${DIR}/check.jpg`)
console.log(`${items.length - failed} of ${items.length} passed. Mismatches are marked red in ${DIR}/check.jpg`)
process.exitCode = failed ? 1 : 0
