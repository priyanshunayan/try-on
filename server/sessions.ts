import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { missing, RequestError } from './errors.ts'
import type { Store } from './store.ts'

const year = 365 * 24 * 3600
const token = () => randomBytes(32).toString('base64url')
const hash = (value: string) => createHash('sha256').update(value).digest('hex')

declare module 'fastify' {
  interface FastifyRequest {
    visitor: string
  }
}

export function checkOrigin(request: FastifyRequest) {
  if (request.method === 'GET') return
  const { origin, host } = request.headers
  if (request.headers['sec-fetch-site'] === 'cross-site' ||
    (origin !== undefined && origin !== 'https://' + host && origin !== 'http://' + host)) {
    throw new RequestError('Open Swish to do that.', 403)
  }
}

type SessionOptions = { onFly: boolean; secure: boolean; newSessionLimit: number }

export function sessions(app: FastifyInstance, store: Store, { onFly, secure, newSessionLimit }: SessionOptions) {
  const db = store.db
  const newSession = app.createRateLimit({ max: newSessionLimit, timeWindow: '1 hour' })
  app.decorateRequest('visitor', '')

  function setCookie(reply: FastifyReply, visitor: string, secret = token()) {
    db.prepare(`INSERT INTO sessions(hash,visitor,expires) VALUES (?,?,?)
      ON CONFLICT(hash) DO UPDATE SET expires=excluded.expires`).run(hash(secret), visitor, Date.now() + year * 1000)
    reply.setCookie('swish', secret, { path: '/', httpOnly: true, secure, sameSite: 'lax', maxAge: year })
  }

  async function checkNew(request: FastifyRequest) {
    const limit = await newSession(request)
    if (!limit.isAllowed && limit.isExceeded) throw new RequestError('Please try again in an hour.', 429, 'limit')
  }

  app.addHook('onRequest', async (request, reply) => {
    const route = request.routeOptions.url
    if (!route?.startsWith('/api/')) return
    reply.header('Cache-Control', 'no-store')
    const secret = request.cookies.swish
    const row = secret && db.prepare('SELECT visitor,expires FROM sessions WHERE hash=? AND expires>?').get(hash(secret), Date.now())
    if (row) {
      request.visitor = row.visitor as string
      if (Number(row.expires) < Date.now() + (year - 86400) * 1000) {
        setCookie(reply, request.visitor, secret)
      }
    } else if (route !== '/api/session') {
      throw new RequestError('Open Swish again to start a session.', 401)
    }
  })

  app.post('/api/session', async (request, reply) => {
    if (!request.visitor) {
      await checkNew(request)
      const visitor = randomUUID()
      db.prepare('INSERT INTO visitors(id) VALUES (?)').run(visitor)
      setCookie(reply, visitor)
    }
    return reply.code(204).send()
  })

  app.post('/api/link', async request => {
    const key = token()
    db.prepare('UPDATE visitors SET linkHash=? WHERE id=?').run(hash(key), request.visitor)
    // Fly preserves Host. Do not trust arbitrary forwarded hosts with a private link.
    const forwarded = onFly && (request.headers['fly-forwarded-proto'] ?? request.headers['x-forwarded-proto'])
    const protocol = secure || forwarded === 'https' ? 'https' : request.protocol
    return { url: protocol + '://' + request.host + '/open/' + key }
  })

  function byLink(key: string) {
    const row = db.prepare('SELECT id FROM visitors WHERE linkHash=?').get(hash(key))
    if (!row) missing()
    return row.id as string
  }

  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, _body, done) => done(null, {}))
  app.get<{ Params: { token: string } }>('/open/:token', (request, reply) => {
    byLink(request.params.token)
    if (request.method === 'GET') reply.header('Referrer-Policy', 'same-origin')
    return reply.header('Cache-Control', 'no-store')
      .header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
      .type('text/html').send(`<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1"><title>Swish</title>
      <style>body{display:grid;place-items:center;min-height:90vh;background:#2356d6;color:white;font:16px system-ui;text-align:center}
      button{background:white;color:#101224;border:0;border-radius:32px;padding:18px 32px;font:bold 18px system-ui}</style>
      <form method="post"><p>This link opens a private closet.</p><button>Open my closet</button></form></html>`)
  })
  app.post<{ Params: { token: string } }>('/open/:token', async (request, reply) => {
    const visitor = byLink(request.params.token)
    await checkNew(request)
    setCookie(reply, visitor)
    return reply.header('Cache-Control', 'no-store').redirect('/today', 303)
  })
}
