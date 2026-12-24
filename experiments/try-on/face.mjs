// Puts the person's real face from their own photo back onto the AI-made body.
// Position, size and tilt are matched to the body; only soft lighting is taken from the AI image.
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { H, LABEL, W, load, probability, segment } from './lib.mjs'

const dir = process.argv[2] ?? 'data'
const one = { raw: { width: W, height: H, channels: 1 } }, three = { raw: { width: W, height: H, channels: 3 } }
const crop = existsSync(`${dir}/crop.json`) ? JSON.parse(await readFile(`${dir}/crop.json`)) : null
const photo = sharp(`${dir}/person.jpg`).rotate()
const real = await load(await (crop ? photo.extract(crop) : photo).png().toBuffer())
const ai = await load(JSON.parse(await readFile(`${dir}/ai-base.json`)))
const grey = b => sharp(b, three).greyscale().blur(1.5).extractChannel(0).raw().toBuffer()

async function face(rgb) {
  const mask = await probability(await segment(rgb), [LABEL.face, LABEL.sunglasses])
  let x0 = W, x1 = 0, y0 = H
  for (let i = 0; i < W * H; i++) if (mask[i] > 128) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y) }
  return { mask, cx: (x0 + x1) / 2, width: x1 - x0, top: y0 }
}
const [R, A, gr, ga] = [await face(real), await face(ai), await grey(real), await grey(ai)]
// The features sit in a box about 1.35 face-widths tall below the hairline; that leaves out the neck.
const tall = 1.3 * A.width, cy = A.top + tall / 2, pts = []
for (let y = A.top; y < A.top + tall; y += 2) for (let x = A.cx - A.width / 2; x < A.cx + A.width / 2; x += 2) if (A.mask[(y | 0) * W + (x | 0)] > 128) pts.push([x - A.cx, y - cy])
const start = { k: R.width / A.width, r: 0, x: R.cx, y: R.top + (1.3 * R.width) / 2 }
const at = (t, x, y) => { const c = Math.cos(t.r) * t.k, s = Math.sin(t.r) * t.k; return [t.x + x * c - y * s, t.y + x * s + y * c] }
// Correlation ignores overall brightness, so outdoor and studio light can be compared.
function match(t) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0
  for (const [x, y] of pts) {
    const [u, v] = at(t, x, y), a = ga[Math.round(y + cy) * W + Math.round(x + A.cx)], b = gr[Math.round(v) * W + Math.round(u)]
    if (b === undefined) continue
    n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b
  }
  return (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) || 1)
}
let best = { ...start, score: match(start) }
for (const step of [{ m: 8, k: 0.05, r: 0.06 }, { m: 4, k: 0.025, r: 0.03 }, { m: 2, k: 0.012, r: 0.015 }, { m: 1, k: 0.006, r: 0.007 }, { m: 0.5, k: 0.003, r: 0.004 }]) {
  for (let improved = true, rounds = 0; improved && rounds < 25; rounds++) {
    improved = false
    for (const d of [{ x: step.m }, { x: -step.m }, { y: step.m }, { y: -step.m }, { k: step.k }, { k: -step.k }, { r: step.r }, { r: -step.r }]) {
      const t = { ...best }
      for (const key in d) t[key] += key === 'k' ? d[key] * start.k : d[key]
      const score = match(t)
      if (score > best.score + 1e-5) { best = { ...t, score }; improved = true }
    }
  }
}
// Bring the real face into place.
const placed = Buffer.from(ai), cover = Buffer.alloc(W * H)
for (let y = Math.max(0, A.top - 20) | 0; y < A.top + tall * 1.15; y++) for (let x = (A.cx - A.width) | 0; x < A.cx + A.width; x++) {
  const [u, v] = at(best, x - A.cx, y - cy), x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0
  if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) continue
  const mix = (buf, c, n) => { const p = (a, b) => buf[(b * W + a) * n + c]; return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy }
  const i = y * W + x
  for (let c = 0; c < 3; c++) placed[3 * i + c] = mix(real, c, 3)
  const fadeAtNeck = Math.min(1, Math.max(0, (A.top + tall * 1.1 - y) / (tall * 0.12)))
  cover[i] = Math.min(mix(R.mask, 0, 1), A.mask[i]) > 128 ? 255 * fadeAtNeck : 0
}
const edge = await sharp(cover, one).blur(A.width / 22).extractChannel(0).raw().toBuffer()
const alpha = Buffer.from(edge.map(v => 255 * Math.min(1, Math.max(0, (v / 255 - 0.5) / 0.45))))
// Swap only the broad light and shade: real detail + AI lighting, measured inside the face.
const spread = async rgb => sharp(Buffer.from(rgb.map((v, i) => (v * cover[(i / 3) | 0]) / 255)), three).blur(A.width / 5).raw().toBuffer()
const [lightReal, lightAi, weight] = await Promise.all([spread(placed), spread(ai), sharp(cover, one).blur(A.width / 5).extractChannel(0).raw().toBuffer()])
const out = Buffer.from(ai)
for (let i = 0; i < W * H; i++) {
  if (!alpha[i]) continue
  const a = alpha[i] / 255
  for (let c = 0; c < 3; c++) {
    const j = 3 * i + c, gain = Math.min(1.8, Math.max(0.55, (lightAi[j] + 4) / (lightReal[j] + 4)))
    out[j] = Math.min(255, placed[j] * gain) * a + ai[j] * (1 - a)
  }
}
await sharp(out, three).png().toFile(`${dir}/base.png`)
await writeFile(`${dir}/face.json`, JSON.stringify({ x: A.cx, y: cy, width: A.width, realWidth: Math.round(R.width * (crop?.width ?? W) / W), match: best.score }))
console.log(`${dir.split('/').at(-1).padEnd(6)} match ${best.score.toFixed(2)}  face is ${Math.round(R.width * (crop?.width ?? W) / W)}px wide in the photo, tilt ${(best.r * 57.3).toFixed(1)}°, size x${(1 / best.k).toFixed(2)}`)
