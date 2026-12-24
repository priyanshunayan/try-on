import type { Stylist, TryOn } from './contracts.ts'
import { UserFacingError } from './contracts.ts'
import { logFailure } from './errors.ts'
import { deletePhoto, items, photos, queueLayers } from './closet.ts'
import type { Store } from './store.ts'

export type Services = { store: Store; stylist: Stylist; tryOn: TryOn }

type Job = {
  id: number; visitor: string; kind: 'base' | 'read' | 'layer'; attempts: number
  photo: string | null; item: string | null; version: number | null
}

function current(store: Store, job: Job) {
  return store.db.prepare(`
    SELECT 1 FROM jobs j WHERE j.visitor=? AND j.id=? AND j.status='working'
      AND j.photo IS ? AND j.item IS ?
      AND (j.kind!='layer' OR EXISTS (
        SELECT 1 FROM items i WHERE i.visitor=j.visitor AND i.id=j.item AND i.version=?
      ))
  `).get(job.visitor, job.id, job.photo, job.item, job.version)
}

async function prepare({ store, stylist, tryOn }: Services, job: Job) {
  const { visitor, item, photo } = job
  const db = store.db
  if (job.kind === 'base') {
    const input = photos(store, visitor).find(p => p.id === photo)!.input!
    const { base, reference, meta, defaults } = await tryOn.prepareBase(store.read(input))
    return () => {
      for (const old of photos(store, visitor)) if (old.id !== photo) deletePhoto(store, visitor, old)
      db.prepare(`
        UPDATE photos SET input=NULL,base=?,reference=?,meta=?,top=?,bottom=?,shoes=?
        WHERE visitor=? AND id=?
      `).run(store.save(base), store.save(reference, 'png'), JSON.stringify(meta),
        store.save(defaults.top), store.save(defaults.bottom), store.save(defaults.shoes), visitor, photo)
      store.discard(input)
    }
  }

  const row = db.prepare('SELECT image FROM items WHERE visitor=? AND id=?').get(visitor, item)!
  const garment = store.read(row.image as string)
  if (job.kind === 'read') {
    const tags = await stylist.readItem(garment)
    return () => {
      db.prepare('UPDATE items SET tags=?,category=coalesce(category,?) WHERE visitor=? AND id=?')
        .run(JSON.stringify(tags), tags.category, visitor, item)
    }
  }

  const base = photos(store, visitor).find(p => p.id === photo)!
  const { name, category } = items(store, visitor, item!)[0]!
  const { layer, clip } = await tryOn.prepareLayer({
    reference: store.read(base.reference!), meta: JSON.parse(base.meta!), garment, item: { name, category },
  })
  return () => {
    db.prepare('INSERT INTO layers(visitor,item,photo,image,clip) VALUES (?,?,?,?,?)')
      .run(visitor, item, photo, store.save(layer), clip ? store.save(clip) : null)
  }
}

async function run(services: Services, job: Job, retryMs: number) {
  const { store } = services
  const { visitor, kind, id } = job
  try {
    const save = await store.budget.run(visitor, kind, () => prepare(services, job))
    store.transaction(() => {
      if (!current(store, job)) return
      save()
      store.db.prepare("UPDATE jobs SET status='ready' WHERE visitor=? AND id=?").run(visitor, id)
      if (kind !== 'layer') queueLayers(store, visitor)
    })
  } catch (error) {
    logFailure({ job: kind }, job.attempts + 1, error)
    store.transaction(() => {
      if (!current(store, job)) return
      if (!(error instanceof UserFacingError) && job.attempts < 2) {
        store.db.prepare("UPDATE jobs SET status='waiting',due=?,attempts=attempts+1 WHERE visitor=? AND id=?")
          .run(Date.now() + retryMs * (job.attempts + 1), visitor, id)
        return
      }
      const problem = error instanceof UserFacingError ? error.message : 'We couldn’t get this ready. Please try again.'
      store.db.prepare("UPDATE jobs SET status='failed',problem=? WHERE visitor=? AND id=?").run(problem, visitor, id)
      if (kind === 'base') {
        store.discard(photos(store, visitor).find(p => p.id === job.photo)!.input)
        store.db.prepare('UPDATE photos SET input=NULL WHERE visitor=? AND id=?').run(visitor, job.photo)
        queueLayers(store, visitor)
      }
    })
  }
}

export function createWorker(services: Services, retryMs = 2000) {
  const { db, budget } = services.store
  // Cancelled jobs still occupy a slot until the underlying call finishes.
  const active = new Map<Job, Promise<void>>()
  let timer: NodeJS.Timeout | undefined

  function tick() {
    if (active.size >= 3) return
    const waiting = db.prepare(`
      SELECT id,visitor,kind,photo,item,version,attempts FROM jobs WHERE status='waiting' AND due<=? ORDER BY id
    `).all(Date.now()) as Job[]
    const blocked = new Set<string>()
    for (const job of waiting) {
      const running = [...active.keys()]
      if (running.filter(j => j.visitor === job.visitor).length >= 2) continue
      if (job.kind === 'base' && running.some(j => j.kind === 'base')) continue
      const key = job.visitor + ':' + job.kind
      if (blocked.has(key)) continue
      if (!budget.available(job.visitor, job.kind)) {
        blocked.add(key)
        continue
      }
      db.prepare("UPDATE jobs SET status='working' WHERE visitor=? AND id=?").run(job.visitor, job.id)
      const task = run(services, job, retryMs).finally(() => active.delete(job))
      active.set(job, task)
      if (active.size >= 3) break
    }
  }

  return {
    start() {
      if (timer) return
      db.exec("UPDATE jobs SET status='waiting' WHERE status='working'")
      timer = setInterval(tick, 250)
      tick()
    },
    async stop() {
      clearInterval(timer)
      timer = undefined
      await Promise.all(active.values())
    },
  }
}
