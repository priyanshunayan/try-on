// node server/tryon/compare.ts <base.png> <garment-render.png> <slot>
// Use the experiment's run.json next to the layers directory to locate the originals.
import { readFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import sharp from 'sharp'
import { WEARABLE } from '../../shared/types.ts'
import { pixels } from './cpu.ts'
import { keyColour } from './prompts.ts'

const [basePath, renderPath, category] = process.argv.slice(2)
const slot = WEARABLE.find(value => value === category)
if (!basePath || !renderPath || !slot) throw new Error('Expected a base render, garment render and wearable slot')
const data = dirname(dirname(resolve(renderPath)))
const dir = dirname(resolve(basePath)) === join(data, 'renders') ? data : dirname(resolve(basePath))
const run = JSON.parse(await readFile(join(dir, 'run.json'), 'utf8'))
type Entry = { id: string; render: string; slot: string; file: string }
const item = (Object.values(run.renders) as Entry[]).find(g => basename(g.render) === basename(renderPath))
if (!item || item.slot !== slot || basename(run.base) !== basename(basePath)) {
  throw new Error('The two renders and slot must match the same experiment run')
}

async function compare(name: string, webp: Buffer) {
  const old = await sharp(join(dir, 'layers', name + '.webp')).ensureAlpha().raw().toBuffer()
  const current = await sharp(webp).ensureAlpha().raw().toBuffer()
  if (old.length !== current.length) throw new Error('Image sizes differ')
  let changed = 0, max = 0
  for (let i = 0; i < old.length; i += 4) {
    let delta = 0
    for (let c = 0; c < 4; c++) delta = Math.max(delta, Math.abs(old[i + c]! - current[i + c]!))
    if (delta) changed++
    max = Math.max(max, delta)
  }
  console.log(`${name}: ${changed}/${old.length / 4} pixels differ, max channel difference ${max}`)
  if (changed) process.exitCode = 1
}

const modelDir = join(data, 'models')
const reference = await readFile(basePath)
const { base, defaults, meta } = await pixels('base', { modelDir, reference })
await compare('base', base)
await compare('base-top', defaults.top)
await compare('base-bottom', defaults.bottom)
await compare('sneakers', defaults.shoes)
const key = slot === 'jacket' ? await keyColour(await readFile(join(data, 'garments', item.file))) : undefined
const { layer, clip } = await pixels('layer', { modelDir, reference, meta, image: await readFile(renderPath), slot, key })
await compare(item.id, layer)
if (slot === 'jacket') {
  if (!clip) throw new Error('Missing jacket clip')
  await compare(item.id + '-clip', clip)
}
