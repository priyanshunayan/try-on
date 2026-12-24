// Local-only page server. The original photo is never served, only the finished layers.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }
const port = Number(process.env.PORT ?? 4173)
createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  const path = pathname === '/' ? '/index.html' : pathname
  const file = /^\/(index\.html|[\w-]+\.woff2)$/.test(path) ? `public${path}` : /^\/(people\/[a-z]+\/)?(manifest\.json|layers\/[\w-]+\.webp|garments\/[\w-]+\.jpg)$/.test(path) ? `data${path}` : null
  try {
    if (!file) throw new Error('not allowed')
    const body = await readFile(new URL(file, import.meta.url))
    res.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache' }).end(body)
  } catch { res.writeHead(404).end('Not found') }
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`))
