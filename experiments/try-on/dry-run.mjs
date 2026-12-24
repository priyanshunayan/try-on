// Builds stand-in renders from the earlier fitting-room experiment, each nudged by a few
// pixels, so the cut-out and alignment steps can be tested without paying for images.
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
const src = process.argv[2]
const L = { t1: [17, 0, 0], p1: [18, 0, 755], s1: [19, 0, 1342], t2: [20, 0, 0], p2: [21, 0, 755], t3: [23, 0, 0], p3: [24, 0, 755], s3: [25, 0, 1342], face: [26, 0, 0], j1: [27, 0, 0] }
const at = k => ({ input: `${src}/0${L[k][0]}.webp`, left: L[k][1], top: L[k][2] })
await mkdir('data/dry/renders', { recursive: true }); await mkdir('data/dry/garments', { recursive: true })
async function look(name, keys, [dx, dy] = [0, 0]) {
  const flat = await sharp({ create: { width: 1024, height: 1536, channels: 4, background: '#e8dcd4' } }).composite(keys.map(at)).png().toBuffer()
  const file = `data/dry/renders/${name}.png`
  await sharp(flat).extend({ left: 20, right: 20, top: 20, bottom: 20, extendWith: 'copy' }).toBuffer()
    .then(b => sharp(b).extract({ left: 20 - dx, top: 20 - dy, width: 1024, height: 1536 }).png().toFile(file))
  return file
}
const base = await look('base', ['s3', 'p1', 't3', 'face'])
const set = [
  ['oxford', 'Blue Oxford shirt', 'top', ['s3', 'p1', 't1', 'face'], [6, -4]],
  ['birch', 'Cream twill shirt', 'top', ['s3', 'p1', 't2', 'face'], [-5, 3]],
  ['jean', 'Blue jeans', 'bottom', ['s3', 'p2', 't3', 'face'], [3, 7]],
  ['olive', 'Olive trousers', 'bottom', ['s3', 'p3', 't3', 'face'], [-8, 0]],
  ['chore', 'Olive jacket', 'jacket', ['s3', 'p1', 't3', 'j1', 'face'], [4, 4]],
]
const renders = {}
for (const [id, name, slot, keys, shift] of set) {
  renders[id] = { id, name, slot, file: `${id}.jpg`, render: await look(id, keys, shift) }
  await copyFile(`data/garments/${id}.jpg`, `data/dry/garments/${id}.jpg`)
}
await writeFile('data/dry/run.json', JSON.stringify({ base, renders }, null, 2))
