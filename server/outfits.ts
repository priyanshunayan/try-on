import { createHash, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { OCCASIONS } from '../shared/types.ts'
import type { Item, Occasion, Outfit, Suggestion } from '../shared/types.ts'
import type { StylistItem, SuggestInput } from './contracts.ts'
import { items } from './closet.ts'
import { missing, RequestError } from './errors.ts'
import type { Services } from './jobs.ts'
import type { Store } from './store.ts'

function tags({ id, name, category, colours, pattern, formality, warmth, fit }: Item): StylistItem {
  return { id, name, category, colours, pattern, formality, warmth, fit }
}

export function outfits(store: Store, visitor: string, id?: string): Outfit[] {
  const rows = store.db.prepare(`
    SELECT id,itemIds,occasion,reason,saved,wornOn FROM outfits
    WHERE visitor=? AND (? IS NULL OR id=?) ORDER BY rowid DESC
  `).all(visitor, id ?? null, id ?? null)
  return rows.map(row => ({
    id: row.id as string, itemIds: JSON.parse(row.itemIds as string), occasion: row.occasion as Occasion,
    reason: row.reason as string, saved: !!row.saved, wornOn: row.wornOn as string || undefined,
  }))
}

type Flags = Pick<Outfit, 'wornOn'> & { saved?: boolean }

function flags(body: Flags) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError('Choose an outfit.')
  const { saved, wornOn } = body
  if (saved !== undefined && typeof saved !== 'boolean') throw new RequestError('Choose whether to save this outfit.')
  if (wornOn !== undefined && (typeof wornOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(wornOn)
    || !Number.isFinite(Date.parse(wornOn)) || new Date(wornOn).toISOString().slice(0, 10) !== wornOn)) {
    throw new RequestError('Choose a valid date.')
  }
  return { saved: saved === undefined ? null : Number(saved), wornOn: wornOn ?? null }
}

export function outfitRoutes(app: FastifyInstance, { store, stylist }: Services) {
  const db = store.db
  const cache = new Map<string, Promise<Suggestion[]>>()
  let cacheDay = ''

  app.get<{ Querystring: { occasion?: Occasion; item?: string; count?: string } }>('/api/suggestions', async request => {
    const { visitor, query } = request
    const occasion = query.occasion || 'everyday'
    const count = Number(query.count || 1)
    if (!OCCASIONS.includes(occasion) || !Number.isInteger(count) || count < 1 || count > 20) {
      throw new RequestError('Choose an occasion and between 1 and 20 outfits.')
    }
    const closet = items(store, visitor).filter(i => i.list === 'closet' && !i.inWash && i.reading === 'ready')
    if (query.item && !closet.some(i => i.id === query.item)) missing()
    if (!closet.length) return { outfits: [] }
    const now = Date.now()
    const today = new Date(now).toISOString().slice(0, 10)
    const since = new Date(now - 2 * 86400000).toISOString().slice(0, 10)
    if (cacheDay !== today) {
      cache.clear()
      cacheDay = today
    }
    const recent = db.prepare(`
      SELECT itemSet FROM outfits WHERE visitor=? AND wornOn BETWEEN ? AND ? ORDER BY itemSet
    `).all(visitor, since, today)
    const input: SuggestInput = {
      items: closet.map(tags), occasion, count, mustInclude: query.item || undefined,
      avoid: recent.map(row => JSON.parse(row.itemSet as string)),
    }
    const key = createHash('sha256').update(JSON.stringify([visitor, input])).digest('hex')
    const cached = cache.get(key)
    if (cached) return { outfits: await cached }
    if (!store.budget.available(visitor, 'style')) {
      return { outfits: await stylist.suggest({ ...input, rulesOnly: true }) }
    }
    // Concurrent reloads share one call. Failed calls must be retryable.
    const pending = store.budget.run(visitor, 'style', () => stylist.suggest(input))
    if (cache.size >= 500) cache.delete(cache.keys().next().value!)
    cache.set(key, pending)
    try {
      return { outfits: await pending }
    } catch (error) {
      if (cache.get(key) === pending) cache.delete(key)
      throw error
    }
  })

  app.get<{ Params: { id: string } }>('/api/items/:id/verdict', request => {
    const all = items(store, request.visitor)
    const candidate = all.find(i => i.id === request.params.id && i.list !== 'closet')
    if (!candidate) missing()
    if (candidate.reading !== 'ready') throw new RequestError('This item isn’t ready yet.')
    const closet = all.filter(i => i.list === 'closet' && i.reading === 'ready')
    return stylist.judge(tags(candidate), closet.map(tags))
  })

  app.post<{ Body: Omit<Outfit, 'id' | 'saved'> & Flags }>('/api/outfits', (request, reply) => {
    const { visitor, body } = request
    const { saved, wornOn } = flags(body)
    const { itemIds, occasion, reason } = body
    if (!Array.isArray(itemIds) || !itemIds.length || new Set(itemIds).size !== itemIds.length ||
      !OCCASIONS.includes(occasion) || typeof reason !== 'string' || !reason.trim() || reason.length > 500) {
      throw new RequestError('Choose items, an occasion and a reason for this outfit.')
    }
    const owned = new Set(items(store, visitor).map(i => i.id))
    if (itemIds.some(id => !owned.has(id))) missing()
    const row = db.prepare(`
      INSERT INTO outfits(visitor,id,itemSet,itemIds,occasion,reason,saved,wornOn)
      VALUES (?,?,?,?,?,?,coalesce(?,0),?)
      ON CONFLICT(visitor,itemSet) DO UPDATE SET occasion=excluded.occasion,reason=excluded.reason,
        itemIds=excluded.itemIds,saved=coalesce(?,saved),wornOn=coalesce(?,wornOn)
      RETURNING id
    `).get(visitor, randomUUID(), JSON.stringify(itemIds.toSorted()), JSON.stringify(itemIds),
      occasion, reason.trim(), saved, wornOn, saved, wornOn)!
    return reply.code(201).send(outfits(store, visitor, row.id as string)[0])
  })

  app.patch<{ Params: { id: string }; Body: Flags }>('/api/outfits/:id', request => {
    const { visitor, body, params: { id } } = request
    const { saved, wornOn } = flags(body)
    if (saved === null && !wornOn) throw new RequestError('Choose a change to this outfit.')
    const result = db.prepare('UPDATE outfits SET saved=coalesce(?,saved),wornOn=coalesce(?,wornOn) WHERE visitor=? AND id=?')
      .run(saved, wornOn, visitor, id)
    if (!result.changes) missing()
    return outfits(store, visitor, id)[0]!
  })
}
