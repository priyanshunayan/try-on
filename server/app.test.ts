import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Item, State } from '../shared/types.ts'
import { buildApp } from './app.ts'
import { UserFacingError } from './contracts.ts'
import { createFakeStylist, createFakeTryOn } from './fakes.ts'
import { createWorker } from './jobs.ts'
import { Store } from './store.ts'

let dir: string
let store: Store
let app: ReturnType<typeof buildApp>
let stylist: ReturnType<typeof createFakeStylist>
let worker: ReturnType<typeof createWorker>
const image = await sharp({ create: { width: 32, height: 25, channels: 3, background: 'red' } }).png().toBuffer()

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'swish-api-'))
  const distDir = join(dir, 'dist')
  mkdirSync(distDir)
  writeFileSync(join(distDir, 'index.html'), '<title>Swish</title>')
  store = new Store(dir)
  stylist = createFakeStylist()
  const services = { store, stylist, tryOn: createFakeTryOn() }
  app = buildApp({ ...services, config: { production: true, distDir } })
  worker = createWorker(services)
  await app.ready()
})

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.useRealTimers()
  await app.close()
  await worker.stop()
  store.close()
  rmSync(dir, { recursive: true, force: true })
})

function send(cookie: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) {
  return app.inject({ method, url, headers: { cookie }, payload })
}

async function session() {
  const res = await send('', 'POST', '/api/session')
  expect(res.statusCode).toBe(204)
  return 'swish=' + res.cookies[0]!.value
}

async function state(cookie: string) {
  const res = await send(cookie, 'GET', '/api/state')
  expect(res.statusCode).toBe(200)
  return res.json<State>()
}

function postImage(cookie: string, list = 'closet', buffer = image, filename = 'item.png') {
  const body = list === 'body'
  const field = body ? '' : '--swish\r\nContent-Disposition: form-data; name="list"\r\n\r\n' + list + '\r\n'
  return app.inject({
    method: 'POST', url: body ? '/api/photo' : '/api/items',
    headers: { cookie, 'content-type': 'multipart/form-data; boundary=swish' },
    payload: Buffer.concat([
      Buffer.from('--swish\r\nContent-Disposition: form-data; name="photo"; filename="' + filename + '"\r\nContent-Type: image/png\r\n\r\n'),
      buffer, Buffer.from('\r\n' + field + '--swish--\r\n'),
    ]),
  })
}

async function add(cookie: string, list = 'closet') {
  const res = await postImage(cookie, list)
  expect(res.statusCode).toBe(202)
  return res.json<Item>()
}

test('private links open another independent session and expire only on replacement', async () => {
  const owner = await session()
  const item = await add(owner)
  const host = 'closet.example'
  const link = await app.inject({ method: 'POST', url: '/api/link', headers: { cookie: owner, host } })
  const { pathname: url, origin } = new URL(link.json().url)
  expect(origin).toBe('https://' + host)
  expect(link.headers['referrer-policy']).toBe('no-referrer')
  const digest = (secret: string) => createHash('sha256').update(secret).digest('hex')
  const sessionHash = digest(owner.slice('swish='.length))
  const linkHash = digest(basename(url))
  expect(sessionHash !== linkHash).toBe(true)
  expect(!!store.db.prepare(`
    SELECT 1 FROM sessions JOIN visitors ON visitor=id WHERE hash=? AND linkHash=?
  `).get(sessionHash, linkHash)).toBe(true)
  const preview = await app.inject({ url, headers: { host, 'sec-fetch-site': 'cross-site' } })
  expect(preview.statusCode).toBe(200)
  expect(preview.headers['referrer-policy']).toBe('same-origin')
  expect(preview.body).toContain('This link opens a private closet.')
  expect(preview.body).toContain('<form method="post">')
  expect(preview.cookies.length).toBe(0)
  for (let i = 0; i < 2; i++) {
    const opened = await app.inject({ url, method: 'POST', payload: '', headers: {
      host, origin, referer: origin + url, 'content-type': 'application/x-www-form-urlencoded',
      'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document',
    } })
    expect(opened.statusCode).toBe(303)
    expect(opened.headers['referrer-policy']).toBe('no-referrer')
    expect(opened.headers.location).toBe('/today')
    const cookie = opened.cookies[0]!
    expect(!!cookie.secure && !!cookie.httpOnly && cookie.sameSite === 'Lax' && cookie.maxAge === 31536000).toBe(true)
    expect((await state('swish=' + cookie.value)).items[0]?.id).toBe(item.id)
  }
  await send(owner, 'POST', '/api/link')
  expect((await send('', 'POST', url)).statusCode).toBe(404)
  expect((await state(owner)).items.length).toBe(1)
})

test('page fallback, authentication, cross-site writes and session creation limit', async () => {
  expect((await send('', 'GET', '/closet/item')).body).toContain('<title>Swish')
  expect((await send('', 'GET', '/api/no-such-route')).statusCode).toBe(404)
  expect((await send('swish=wrong', 'GET', '/api/state')).statusCode).toBe(401)
  for (const headers of [{ origin: 'https://elsewhere.test' }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' }]) {
    expect((await app.inject({ method: 'POST', url: '/api/session', headers })).statusCode).toBe(403)
  }
  const cookie = await session()
  for (let i = 1; i < 10; i++) await session()
  const over = await send('', 'POST', '/api/session')
  expect(over.statusCode).toBe(429)
  expect(over.json().code).toBe('limit')
  expect((await send(cookie, 'POST', '/api/session')).statusCode).toBe(204)
})

test('a correctable read failure is visible until a manual retry succeeds', async () => {
  const cookie = await session()
  const item = await add(cookie)
  const read = stylist.readItems
  stylist.readItems = async () => { throw new UserFacingError('Make sure the whole item is visible.') }
  worker.start()
  await worker.stop()
  expect((await state(cookie)).items[0]).toMatchObject({
    reading: 'failed', layer: { status: 'none' }, problem: 'Make sure the whole item is visible.',
  })
  stylist.readItems = read
  const retry = await send(cookie, 'POST', '/api/items/' + item.id + '/retry')
  expect(retry.statusCode).toBe(202)
  expect(retry.json().problem).toBeUndefined()
  worker.start()
  await worker.stop()
  expect((await state(cookie)).items[0]?.reading).toBe('ready')
})

test('visitor isolation, outfit deduplication and deletion', async () => {
  const owner = await session()
  const other = await session()
  const a = await add(owner)
  const b = await add(owner)
  const input = { itemIds: [a.id, b.id], occasion: 'work', reason: 'These colours go together.' }
  const created = await send(owner, 'POST', '/api/outfits', { ...input, saved: true })
  expect(created.statusCode).toBe(201)
  const id = created.json().id
  const update = await send(owner, 'POST', '/api/outfits', { ...input, itemIds: [b.id, a.id], wornOn: '2026-10-10' })
  expect(update.json()).toMatchObject({ id, saved: true, wornOn: '2026-10-10' })
  expect((await state(other)).items).toEqual([])
  expect((await state(other)).outfits).toEqual([])
  for (const response of await Promise.all([
    send(other, 'GET', a.photoUrl),
    send(other, 'PATCH', '/api/items/' + a.id, { inWash: true }),
    send(other, 'DELETE', '/api/items/' + a.id),
    send(other, 'POST', '/api/items/' + a.id + '/retry'),
    send(other, 'POST', '/api/outfits', input),
    send(other, 'PATCH', '/api/outfits/' + id, { saved: false }),
    send(other, 'GET', '/api/items/' + a.id + '/verdict'),
  ])) expect(response.statusCode).toBe(404)
  expect((await state(owner)).outfits).toMatchObject([{ id, saved: true }])
  expect((await send(owner, 'DELETE', '/api/items/' + a.id)).statusCode).toBe(204)
  expect((await state(owner)).outfits).toMatchObject([{ id, itemIds: [b.id], saved: true }])
  expect((await send(owner, 'DELETE', '/api/items/' + b.id)).statusCode).toBe(204)
  expect((await state(owner)).outfits).toEqual([])
  expect((await send(owner, 'GET', a.photoUrl)).statusCode).toBe(404)
  expect(existsSync(join(store.files, basename(a.photoUrl)))).toBe(false)
})

test('rejects invalid, oversized and undecodable HEIC uploads and strips metadata', async () => {
  const cookie = await session()
  expect((await postImage(cookie, 'body', Buffer.from('hello'))).statusCode).toBe(400)
  expect((await postImage(cookie, 'closet', Buffer.from('hello'), 'item.heic')).json().error).toContain('HEIC')
  const large = await postImage(cookie, 'closet', Buffer.alloc(15 * 1024 * 1024 + 5))
  expect(large.statusCode).toBe(413)
  expect(large.json().code).toBe('too_large')
  const source = await sharp(image).resize(3200, 2500).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const uploaded = await postImage(cookie, 'closet', source)
  const file = await send(cookie, 'GET', uploaded.json().photoUrl)
  expect(file.headers['cache-control']).toBe('private, max-age=31536000, immutable')
  const metadata = await sharp(file.rawPayload).metadata()
  expect(metadata).toMatchObject({ format: 'jpeg', height: 2048, width: 1600 })
  expect(metadata.exif).toBeUndefined()
})

test('checking replaces only unsaved checks and excludes them and laundry from suggestions', async () => {
  const cookie = await session()
  const old = await add(cookie, 'checking')
  const saved = await add(cookie, 'checking')
  expect(existsSync(join(store.files, basename(old.photoUrl)))).toBe(false)
  await send(cookie, 'PATCH', '/api/items/' + saved.id, { list: 'wishlist' })
  const candidate = await add(cookie, 'checking')
  const washed = await add(cookie)
  const clean = await add(cookie)
  await send(cookie, 'PATCH', '/api/items/' + washed.id, { inWash: true })
  worker.start()
  await expect.poll(async () => (await state(cookie)).items.filter(i => i.reading === 'ready').length).toBe(4)
  const suggestions = await send(cookie, 'GET', '/api/suggestions?occasion=work&item=' + clean.id)
  expect(suggestions.json().outfits).toMatchObject([{ occasion: 'work', itemIds: [clean.id] }])
  expect((await send(cookie, 'GET', '/api/items/' + candidate.id + '/verdict')).statusCode).toBe(200)
})

test('fake worker produces private WebP previews, then changing to bag removes the layer', async () => {
  const owner = await session()
  const other = await session()
  await postImage(owner, 'body')
  const item = await add(owner)
  worker.start()
  await expect.poll(async () => (await state(owner)).items[0]!.layer.status, { timeout: 5000 }).toBe('ready')
  const ready = await state(owner)
  for (const url of [ready.photo!.baseUrl!, ready.photo!.defaults!.top, ready.items[0]!.layer.url!]) {
    expect((await send(other, 'GET', url)).statusCode).toBe(404)
    const file = await send(owner, 'GET', url)
    const info = await sharp(file.rawPayload).metadata()
    expect(info).toMatchObject({ width: 1024, height: 1536, format: 'webp' })
  }
  const patch = await send(owner, 'PATCH', '/api/items/' + item.id, { category: 'bag' })
  expect(patch.json().layer).toEqual({ status: 'none' })
  expect((await send(owner, 'GET', ready.items[0]!.layer.url!)).statusCode).toBe(404)
})

test('budget exhaustion applies to all visitors and leaves existing jobs waiting', async () => {
  const owner = await session()
  const other = await session()
  await add(owner)
  store.budget.onSpend('layer', 10)
  worker.start()
  expect((await state(owner)).items[0]!.reading).toBe('waiting')
  expect((await state(other)).aiAvailable).toBe(false)
  const rejected = await postImage(other)
  expect(rejected.statusCode).toBe(429)
  expect(rejected.json().code).toBe('limit')
})

test.each([false, true])('session limit and public link respect the proxy boundary (Fly = %s)', async onFly => {
  await app.close()
  vi.stubEnv('FLY_APP_NAME', onFly ? 'swish' : undefined)
  app = buildApp({ store, stylist, tryOn: createFakeTryOn(), config: { newSessionLimit: 1 } })
  const host = 'swish.example'
  const headers = {
    host, 'fly-forwarded-proto': 'https', 'x-forwarded-host': 'other.example', 'x-forwarded-proto': 'https',
    'fly-client-ip': '192.0.2.1',
  }
  const create = (ip: string) => app.inject({
    method: 'POST', url: '/api/session', headers: { ...headers, 'fly-client-ip': ip, 'x-forwarded-for': ip },
  })
  const first = await create('192.0.2.1')
  expect(first.statusCode).toBe(204)
  expect((await create('192.0.2.1')).statusCode).toBe(429)
  expect((await create('192.0.2.2')).statusCode).toBe(onFly ? 204 : 429)
  const link = await app.inject({
    method: 'POST', url: '/api/link', headers: { ...headers, cookie: 'swish=' + first.cookies[0]!.value },
  })
  expect(new URL(link.json().url).origin).toBe((onFly ? 'https://' : 'http://') + host)
})

test('loading a large closet does not consume the API limit or refresh a new session', async () => {
  const cookie = await session()
  const item = await add(cookie)
  const writes = () => store.db.prepare('SELECT total_changes() n').get()!.n
  const before = writes()
  for (let i = 0; i < 305; i++) {
    const file = await send(cookie, 'GET', item.photoUrl)
    expect(file.statusCode).toBe(200)
    expect(file.cookies.length).toBe(0)
  }
  const response = await send(cookie, 'GET', '/api/state')
  expect(response.statusCode).toBe(200)
  expect(writes()).toBe(before)
  store.db.prepare('UPDATE sessions SET expires=expires-86401000 WHERE hash=?')
    .run(createHash('sha256').update(cookie.slice(6)).digest('hex'))
  expect((await send(cookie, 'GET', '/api/state')).cookies.length).toBe(1)
  expect((await send(cookie, 'GET', '/api/state')).cookies.length).toBe(0)
})

test('500 logs use route templates and omit private link, cookie and request data', async () => {
  const owner = await session()
  const link = await send(owner, 'POST', '/api/link')
  const url = new URL(link.json().url).pathname
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(store.db, 'prepare').mockImplementationOnce(() => {
    throw new Error('Lookup failed\n' + url + ' ' + owner)
  })
  const response = await send(owner, 'POST', url, { private: 'request data' })
  expect(response.statusCode).toBe(500)
  expect(log).toHaveBeenCalledTimes(1)
  expect(JSON.parse(log.mock.calls[0]![0])).toEqual({ route: 'POST /open/:token', attempt: 1, message: 'Lookup failed' })
})
