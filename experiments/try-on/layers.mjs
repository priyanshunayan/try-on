// Turns each render into a see-through layer that lines up with the base photo.
// Runs locally with a clothing segmentation model. No API calls, no hand alignment.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { FIXED, H, LABEL, W, keyColour, keyStrength, load, probability, segment } from './lib.mjs'

const dir = process.argv[2] ?? 'data'
// Arms travel with tops and jackets, because sleeve length changes how much arm shows.
const TAKE = {
  top: [LABEL.upper, LABEL.dress, LABEL.armL, LABEL.armR, LABEL.scarf, LABEL.bag],
  bottom: [LABEL.pants, LABEL.skirt, LABEL.belt, LABEL.legL, LABEL.legR],
  // Pockets are sometimes mistaken for a bag. The base photo never has a real one.
  jacket: [LABEL.upper, LABEL.dress, LABEL.armL, LABEL.armR, LABEL.bag],
  dress: [LABEL.upper, LABEL.dress, LABEL.skirt, LABEL.pants, LABEL.belt, LABEL.armL, LABEL.armR, LABEL.legL, LABEL.legR, LABEL.scarf],
  shoes: [LABEL.shoeL, LABEL.shoeR, LABEL.legL, LABEL.legR],
}

// The model redraws the whole picture and can drift by a few pixels. Find the shift and
// scale that best match the head, which should never change.
async function align(base, render, fixed) {
  const s = 2, w = W / s, h = H / s
  const grey = b => sharp(b, { raw: { width: W, height: H, channels: 3 } }).resize(w, h).greyscale().extractChannel(0).raw().toBuffer()
  const mask = await sharp(fixed, { raw: { width: W, height: H, channels: 1 } }).resize(w, h).extractChannel(0).raw().toBuffer()
  const a = await grey(base), b = await grey(render), points = []
  let cx = 0, cy = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x] > 160) { points.push(x, y); cx += x; cy += y }
  const count = points.length / 2
  if (count < 200) return { dx: 0, dy: 0, scale: 1, error: null }
  cx /= count; cy /= count
  const cost = (dx, dy, k, samples) => {
    const step = Math.max(1, Math.floor(count / samples))
    let sum = 0, used = 0
    for (let i = 0; i < count; i += step) {
      const x = points[2 * i], y = points[2 * i + 1]
      const u = Math.round(cx + (x - cx) * k + dx), v = Math.round(cy + (y - cy) * k + dy)
      if (u < 0 || v < 0 || u >= w || v >= h) continue
      sum += Math.abs(a[y * w + x] - b[v * w + u]); used++
    }
    return used ? sum / used : Infinity
  }
  const before = cost(0, 0, 1, 6000)
  // Shift and scale are searched together: a coarse shift grid can land on a wrong scale.
  const search = (o, range, scales, samples) => {
    let best = { ...o, c: cost(o.dx, o.dy, o.k, samples) }
    for (const dk of scales) for (let dy = -range; dy <= range; dy++) for (let dx = -range; dx <= range; dx++) {
      const c = cost(o.dx + dx, o.dy + dy, o.k + dk, samples)
      if (c < best.c - 1e-6) best = { dx: o.dx + dx, dy: o.dy + dy, k: o.k + dk, c }
    }
    return best
  }
  let best = search({ dx: 0, dy: 0, k: 1 }, 20, [0, -0.01, 0.01, -0.02, 0.02, -0.03, 0.03, -0.04, 0.04], 900)
  best = search(best, 2, [0, -0.0075, -0.005, -0.0025, 0.0025, 0.005, 0.0075], 6000)
  // A wrong scale moves the feet far more than the head, so only trust a clear improvement.
  if (best.c > before * 0.8) best = { dx: 0, dy: 0, k: 1, c: before }
  return { dx: best.dx * s, dy: best.dy * s, scale: best.k, cx: cx * s, cy: cy * s, before, error: best.c }
}
// Resample `src` so it sits exactly on the base photo.
function warp(src, channels, t) {
  if (!t.dx && !t.dy && t.scale === 1) return src
  const out = Buffer.alloc(W * H * channels)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = t.cx + (x - t.cx) * t.scale + t.dx, v = t.cy + (y - t.cy) * t.scale + t.dy
    const x0 = Math.min(W - 2, Math.max(0, Math.floor(u))), y0 = Math.min(H - 2, Math.max(0, Math.floor(v)))
    const fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0))
    for (let c = 0; c < channels; c++) {
      const p = (xx, yy) => src[(yy * W + xx) * channels + c]
      out[(y * W + x) * channels + c] = (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy
    }
  }
  return out
}

// Remove the base arms, trousers and shoes, and the rim of the T-shirt, so they never peek out
// from behind a slimmer garment. Every outfit brings its own arms, trousers and shoes.
async function withoutClothesRim(base, seg, longHair) {
  const one = { raw: { width: W, height: H, channels: 1 } }
  const soften = (b, sigma) => sharp(b, one).blur(sigma).extractChannel(0).raw().toBuffer()
  const [cloth, back, keep, lower] = await Promise.all([
    probability(seg, [LABEL.upper, LABEL.pants, LABEL.belt, LABEL.skirt, LABEL.dress, LABEL.shoeL, LABEL.shoeR, LABEL.armL, LABEL.armR, LABEL.bag]), probability(seg, [0]),
    probability(seg, FIXED), probability(seg, [LABEL.pants, LABEL.shoeL, LABEL.shoeR, LABEL.armL, LABEL.armR, LABEL.bag]),
  ])
  // Hair below the chin comes with each top, so it lies naturally on that garment.
  for (let i = 0; i < W * H; i++) if (longHair[i]) { cloth[i] = Math.max(cloth[i], longHair[i]); lower[i] = Math.max(lower[i], longHair[i]); keep[i] = Math.max(0, keep[i] - longHair[i]) }
  const clean = await soften(Buffer.from(back.map(v => (v > 250 ? 255 : 0))), 3)
  const known = Buffer.from(clean.map(v => (v > 250 ? 255 : 0)))
  const masked = Buffer.alloc(W * H * 3)
  for (let i = 0; i < W * H; i++) if (known[i]) for (let c = 0; c < 3; c++) masked[3 * i + c] = base[3 * i + c]
  const spread = sigma => Promise.all([sharp(masked, { raw: { width: W, height: H, channels: 3 } }).blur(sigma).raw().toBuffer(), soften(known, sigma)])
  // A tight blur keeps local shading; the wide one covers spots with little background nearby.
  const [[fill, weight], [fill2, weight2], wide, near, lowerWide] = await Promise.all([spread(25), spread(90), soften(cloth, 5), soften(back, 14), soften(lower, 6)])
  const out = Buffer.from(base)
  for (let i = 0; i < W * H; i++) {
    const a = Math.min(1, wide[i] / 12) * Math.max(Math.min(1, lowerWide[i] / 12), Math.min(1, Math.max(0, (near[i] - 25) / 30))) * (1 - Math.min(1, keep[i] / 128))
    if (!a) continue
    const t = Math.min(1, Math.max(0, (weight[i] - 50) / 60))
    for (let c = 0; c < 3; c++) {
      const tight = weight[i] ? (255 * fill[3 * i + c]) / weight[i] : 0, broad = (255 * fill2[3 * i + c]) / Math.max(1, weight2[i])
      out[3 * i + c] = base[3 * i + c] * (1 - a) + Math.min(255, tight * t + broad * (1 - t)) * a
    }
  }
  return out
}
// Largest connected area of a mask, as 0/1.
function largestArea(mask) {
  const seen = new Uint8Array(W * H), out = new Uint8Array(W * H)
  let best = []
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || mask[start] < 128) continue
    const area = [start]
    seen[start] = 1
    for (let n = 0; n < area.length; n++) {
      const i = area[n], x = i % W
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && mask[j] >= 128) { seen[j] = 1; area.push(j) }
    }
    if (area.length > best.length) best = area
  }
  for (const i of best) out[i] = 1
  return out
}
// Mean over a (2r+1) square, in linear time.
function box(src, r) {
  const mid = new Float32Array(W * H), out = new Float32Array(W * H)
  const pass = (from, to, lines, length, step, stride) => {
    for (let l = 0; l < lines; l++) {
      let sum = 0, n = 0
      const o = l * stride
      for (let i = 0; i < Math.min(r, length); i++) { sum += from[o + i * step]; n++ }
      for (let i = 0; i < length; i++) {
        if (i + r < length) { sum += from[o + (i + r) * step]; n++ }
        if (i - r - 1 >= 0) { sum -= from[o + (i - r - 1) * step]; n-- }
        to[o + i * step] = sum / n
      }
    }
  }
  pass(src, mid, H, W, 1, W); pass(mid, out, W, H, W, 1)
  return out
}
// Guided filter: snaps the coarse mask to the real edges in the picture.
function snapToEdges(mask, rgb, r = 9, eps = 0.0004) {
  const I = new Float32Array(W * H), p = Float32Array.from(mask, v => v / 255)
  for (let i = 0; i < W * H; i++) I[i] = (0.3 * rgb[3 * i] + 0.59 * rgb[3 * i + 1] + 0.11 * rgb[3 * i + 2]) / 255
  const mI = box(I, r), mp = box(p, r), mIp = box(I.map((v, i) => v * p[i]), r), mII = box(I.map(v => v * v), r)
  const a = mI.map((v, i) => (mIp[i] - v * mp[i]) / (mII[i] - v * v + eps)), b = mp.map((v, i) => v - a[i] * mI[i])
  const ma = box(a, r), mb = box(b, r)
  return Buffer.from(I.map((v, i) => 255 * Math.min(1, Math.max(0, ma[i] * v + mb[i]))))
}

const run = JSON.parse(await readFile(`${dir}/run.json`))
await mkdir(`${dir}/layers`, { recursive: true })
const base = await load(run.base)
const baseSeg = await segment(base)
const head = await probability(baseSeg, FIXED)
const baseHair = await probability(baseSeg, [LABEL.hair])
const chin = await (async () => {
  const face = await probability(baseSeg, [LABEL.face, LABEL.sunglasses])
  let x0 = W, x1 = 0, top = H
  for (let i = 0; i < W * H; i++) if (face[i] > 128) { x0 = Math.min(x0, i % W); x1 = Math.max(x1, i % W); top = Math.min(top, (i / W) | 0) }
  return { y: top + 1.25 * (x1 - x0), blend: 0.3 * (x1 - x0) }
})()
// 0 above the chin, 1 below it, with a soft change so strands join up.
const belowChin = i => Math.min(1, Math.max(0, (((i / W) | 0) - chin.y + chin.blend) / chin.blend))
// Base hair only disappears once the garment's own hair is fully there, or the join would be see-through.
const longHair = Buffer.from(baseHair.map((v, i) => v * belowChin(Math.max(0, i - W * Math.ceil(chin.blend)))))
const baseShoes = await probability(baseSeg, [LABEL.shoeL, LABEL.shoeR])
const baseUpper = await probability(baseSeg, [LABEL.upper])
await sharp(await withoutClothesRim(base, baseSeg, longHair), { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 92 }).toFile(`${dir}/layers/base.webp`)

const items = []
// The base photo's own clothes become layers too: they are wearable, and check.mjs needs them.
const own = [['sneakers', 'White sneakers', 'shoes'], ['base-top', 'Grey T-shirt', 'top'], ['base-bottom', 'Grey trousers', 'bottom']].map(([id, name, slot]) => ({ id, name, slot, render: run.base }))
for (const g of [...own, ...Object.values(run.renders)]) {
  const started = Date.now()
  const raw = await load(g.render)
  const t = await align(base, raw, head)
  const render = warp(raw, 3, t)
  await sharp(render, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 92 }).toFile(`${dir}/layers/${g.id}-target.webp`)
  const seg = await segment(render)
  const alpha = snapToEdges(await probability(seg, TAKE[g.slot]), render)

  if (g.slot === 'jacket') {
    const colour = await keyColour(`data/garments/${g.file}`)
    // The jacket is rendered over a bright T-shirt. Cut slightly inside the fabric edge, where
    // the two colours mix, then neutralise any coloured glow that is left.
    const key = Buffer.alloc(W * H)
    for (let i = 0; i < W * H; i++) {
      const [R, G, B] = [render[3 * i], render[3 * i + 1], render[3 * i + 2]]
      const k = keyStrength(colour, R, G, B)
      key[i] = 255 * Math.min(1, Math.max(0, (k - 0.1) / 0.15))
    }
    // Only the T-shirt is one large area of that colour; similar details on the jacket stay.
    const shirt = await sharp(Buffer.from(largestArea(key).map(v => v * 255)), { raw: { width: W, height: H, channels: 1 } }).blur(3).extractChannel(0).raw().toBuffer()
    for (let i = 0; i < W * H; i++) if (shirt[i] < 10 && keyStrength(colour, render[3 * i], render[3 * i + 1], render[3 * i + 2]) < 0.55) key[i] = 0
    const wide = await sharp(key, { raw: { width: W, height: H, channels: 1 } }).median(5).blur(2.2).extractChannel(0).raw().toBuffer()
    const glow = await sharp(Buffer.from(key), { raw: { width: W, height: H, channels: 1 } }).blur(8).extractChannel(0).raw().toBuffer()
    for (let i = 0; i < W * H; i++) {
      alpha[i] *= 1 - Math.min(1, Math.max(0, (wide[i] / 255 - 0.08) / 0.3))
      const [R, G, B] = [render[3 * i], render[3 * i + 1], render[3 * i + 2]]
      if (glow[i] > 4 && colour === 'green') render[3 * i + 1] = Math.min(G, Math.max(R, B) * 1.05)
      else if (glow[i] > 4 && Math.min(R, B) > G) { render[3 * i] = Math.min(R, G * 1.05); render[3 * i + 2] = Math.min(B, G * 1.05) }
    }
  }
  if (g.slot === 'bottom' || g.slot === 'dress') {
    // Socks and ankles are often labelled as shoes. Whatever is not covered by the base shoes comes along.
    const shoes = snapToEdges(await probability(seg, [LABEL.shoeL, LABEL.shoeR, LABEL.legL, LABEL.legR]), render)
    for (let i = 0; i < W * H; i++) alpha[i] = Math.max(alpha[i], Math.min(shoes[i], 255 - Math.min(255, baseShoes[i] * 2)))
  }
  if (g.slot === 'top' || g.slot === 'dress') {
    // Where the base T-shirt collar was but this shirt shows skin, take the new skin.
    const [skin, notPerson] = [await probability(seg, [LABEL.face]), await probability(seg, [0])]
    for (let i = 0; i < W * H; i++) alpha[i] = Math.max(alpha[i], Math.min(skin[i], baseUpper[i] > 40 ? 255 : 0), baseUpper[i] > 15 && ((i / W) | 0) < chin.y + 4 * chin.blend ? 255 - Math.min(255, notPerson[i] * 2) : 0)
  }
  // Keep the real head on top of collars, and tighten the soft edge.
  const newHead = await probability(seg, FIXED)
  const ownHair = g.slot === 'top' || g.slot === 'dress' || g.slot === 'jacket' ? await probability(seg, [LABEL.hair]) : null
  if (ownHair) {
    // Garment and hair are taken as one shape, so there is no seam where they touch.
    const both = snapToEdges(await probability(seg, [...TAKE[g.slot], LABEL.hair]), render)
    for (let i = 0; i < W * H; i++) if (ownHair[i] > 12) alpha[i] = Math.max(alpha[i], both[i] * belowChin(i))
  }
  const rgba = Buffer.alloc(W * H * 4)
  let area = 0
  for (let i = 0; i < W * H; i++) {
    let v = Math.min(1, Math.max(0, (alpha[i] / 255 - 0.45) / 0.3))
    const hairHere = ownHair ? belowChin(i) * Math.min(1, Math.max(ownHair[i], baseHair[i]) / 60) : 0
    v *= 1 - (1 - hairHere) * Math.min(1, Math.max(0, (Math.min(head[i], newHead[i]) / 255 - 0.5) / 0.3))
    rgba[4 * i] = render[3 * i]; rgba[4 * i + 1] = render[3 * i + 1]; rgba[4 * i + 2] = render[3 * i + 2]; rgba[4 * i + 3] = Math.round(255 * v)
    area += v
  }
  if (g.slot === 'jacket') {
    // Soft shadow from the jacket onto whatever is worn underneath.
    const solid = Buffer.alloc(W * H)
    for (let i = 0; i < W * H; i++) solid[i] = rgba[4 * i + 3]
    const [soft, back] = await Promise.all([sharp(solid, { raw: { width: W, height: H, channels: 1 } }).blur(11).extractChannel(0).raw().toBuffer(), probability(seg, [0])])
    for (let y = 6; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = solid[i] / 255
      const shade = 0.6 * soft[i - 6 * W] / 255 * (1 - Math.min(1, back[i] / 100)) * (1 - Math.min(1, newHead[i] / 100)) * (1 - a), total = a + shade
      if (total > 0) for (let c = 0; c < 3; c++) rgba[4 * i + c] = rgba[4 * i + c] * a / total
      rgba[4 * i + 3] = 255 * total
    }
  }
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toFile(`${dir}/layers/${g.id}.webp`)
  const item = { id: g.id, name: g.name, slot: g.slot, photo: g.file && `garments/${g.file}`, layer: `layers/${g.id}.webp` }
  if (g.slot === 'jacket') {
    // Shirts are clipped to this outline, so their sleeves never poke out past the jacket.
    const upperOnly = await probability(seg, [LABEL.upper, LABEL.dress])
    const outside = snapToEdges(await probability(seg, [0]), render)
    const clip = Buffer.alloc(W * H * 4)
    // Below the jacket hem nothing is clipped, or a skirt would be cut to the shape of trousers.
    let hem = 0
    for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x++) if (rgba[4 * (y * W + x) + 3] > 200 && upperOnly[y * W + x] > 128) n++; if (n > 60) hem = y }
    for (let i = 0; i < W * H; i++) clip[4 * i + 3] = (i / W | 0) > hem - 12 ? 255 : 255 * Math.min(1, Math.max(0, (0.35 - outside[i] / 255) / 0.2))
    item.clip = `layers/${g.id}-clip.webp`
    await sharp(clip, { raw: { width: W, height: H, channels: 4 } }).webp({ alphaQuality: 90 }).toFile(`${dir}/${item.clip}`)
  }
  if (g.name) items.push(item)
  console.log(`${g.id.padEnd(8)} shift ${t.dx},${t.dy}px  scale ${t.scale.toFixed(3)}  head difference ${t.before?.toFixed(1)} -> ${t.error?.toFixed(1)}  area ${(100 * area / W / H).toFixed(1)}%  ${Date.now() - started}ms`)
}
await writeFile(`${dir}/manifest.json`, JSON.stringify({ base: 'layers/base.webp', items }, null, 2))
