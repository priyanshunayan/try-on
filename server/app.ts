import { isIP } from 'node:net'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import { CATEGORIES } from '../shared/types.ts'
import type { State } from '../shared/types.ts'
import { waitSeconds } from './jobs.ts'
import type { Services } from './jobs.ts'
import { checkOrigin, sessions } from './sessions.ts'
import { upload } from './uploads.ts'
import { checkBudget, logFailure, missing, RequestError } from './errors.ts'
import { addItem, addPhoto, bodyPhoto, deleteItem, editItem, items } from './closet.ts'
import type { Changes } from './closet.ts'
import { outfitRoutes, outfits } from './outfits.ts'

type Config = { production?: boolean; distDir?: string; newSessionLimit?: number }
type ById = { Params: { id: string } }

export function buildApp({ store, stylist, tryOn, config = {} }: Services & { config?: Config }) {
  const onFly = !!process.env.FLY_APP_NAME
  const app = Fastify({ bodyLimit: 64 * 1024 })
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Referrer-Policy', 'no-referrer')
    checkOrigin(request)
  })
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof RequestError) return reply.code(error.statusCode).send({ error: error.message, code: error.code })
    const status = (error as { statusCode?: number }).statusCode
    if (status === 429) return reply.code(429).send({ error: 'Please try again in a minute.', code: 'limit' })
    if (status === 413) return reply.code(413).send({ error: 'That file is too large.', code: 'too_large' })
    if (status && status < 500) return reply.code(status).send({ error: 'Please check your request.', code: 'bad_request' })
    logFailure({ route: request.method + ' ' + (request.routeOptions.url ?? 'unknown') }, 1, error)
    return reply.code(500).send({ error: 'Something went wrong. Please try again.', code: 'unavailable' })
  })
  app.register(cookie)
  app.register(multipart)
  app.register(rateLimit, {
    max: 300, timeWindow: '1 minute',
    keyGenerator(request) {
      const ip = request.headers['fly-client-ip']
      return onFly && typeof ip === 'string' && isIP(ip) ? ip : request.ip
    },
  })
  app.register(async api => {
    sessions(api, store, { onFly, secure: config.production ?? false, newSessionLimit: config.newSessionLimit ?? 10 })
    outfitRoutes(api, { store, stylist, tryOn })

    api.get('/api/state', ({ visitor }): State => ({
      photo: bodyPhoto(store, visitor), items: items(store, visitor), outfits: outfits(store, visitor),
      aiAvailable: store.budget.available(visitor), waitSeconds: waitSeconds(store, visitor),
    }))

    api.post('/api/photo', async (request, reply) => {
      checkBudget(store, request.visitor, 'base')
      const { buffer } = await upload(request)
      checkBudget(store, request.visitor, 'base')
      return reply.code(202).send(addPhoto(store, request.visitor, buffer))
    })

    api.post('/api/items', async (request, reply) => {
      checkBudget(store, request.visitor, 'read')
      const { buffer, list } = await upload(request, true)
      checkBudget(store, request.visitor, 'read')
      return reply.code(202).send(addItem(store, request.visitor, buffer, list))
    })

    api.patch<ById & { Body: Changes }>('/api/items/:id', ({ visitor, params, body }) => {
      const item = items(store, visitor, params.id)[0]
      if (!item) missing()
      if (!body || !Object.keys(body).length || Object.keys(body).some(k => !['name', 'category', 'inWash', 'list'].includes(k))
        || (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 120))
        || (body.category !== undefined && !CATEGORIES.includes(body.category))
        || (body.inWash !== undefined && typeof body.inWash !== 'boolean')
        || (body.list !== undefined && !['closet', 'checking', 'wishlist'].includes(body.list))) {
        throw new RequestError('Check the changes to this item.')
      }
      if (body.category && body.category !== item.category && body.category !== 'bag' && body.category !== 'accessory'
        && item.reading === 'ready' && bodyPhoto(store, visitor)?.baseUrl) checkBudget(store, visitor, 'layer')
      return editItem(store, visitor, item, body)
    })

    api.delete<ById>('/api/items/:id', ({ visitor, params }, reply) => {
      if (!store.transaction(() => deleteItem(store, visitor, params.id))) missing()
      return reply.code(204).send()
    })

    api.post<ById>('/api/items/:id/retry', ({ visitor, params: { id } }, reply) => {
      const item = items(store, visitor, id)[0]
      if (!item) missing()
      if (item.reading !== 'failed' && item.layer.status !== 'failed') throw new RequestError('This item hasn’t failed.')
      checkBudget(store, visitor, item.reading === 'failed' ? 'read' : 'layer')
      store.db.prepare(`UPDATE jobs SET status='waiting',attempts=0,due=0,problem=NULL
        WHERE visitor=? AND item=? AND status='failed'`).run(visitor, id)
      return reply.code(202).send(items(store, visitor, id)[0])
    })

    const fileLimits = { config: { rateLimit: { max: 3000 } } }
    api.get<{ Params: { name: string } }>('/api/files/:name', fileLimits, ({ visitor, params: { name } }, reply) => {
      if (!store.owns(visitor, name)) missing()
      return reply.header('Cache-Control', 'private, max-age=31536000, immutable').header('Vary', 'Cookie')
        .type(name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp').send(store.read(name))
    })
  })
  if (config.distDir) app.register(fastifyStatic, { root: config.distDir, wildcard: false })
  app.setNotFoundHandler((request, reply) => {
    if (config.distDir && request.method === 'GET' && !/^\/(api|open)(\/|$)/.test(request.url)
      && !request.url.split('?')[0]!.includes('.')) return reply.sendFile('index.html')
    return reply.code(404).send({ error: 'We couldn’t find that.', code: 'not_found' })
  })
  return app
}
