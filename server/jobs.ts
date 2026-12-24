import sharp from 'sharp'
import type { FoundItem, Stylist, TryOn } from './contracts.ts'
import { UserFacingError } from './contracts.ts'
import { logFailure } from './errors.ts'
import { deletePhoto, items, photos, queueLayers, saveClean, saveFound } from './closet.ts'
import type { Store } from './store.ts'

export type Services = { store: Store; stylist: Stylist; tryOn: TryOn }

type Job = {
  id: number; visitor: string; kind: 'base' | 'read' | 'layer' | 'cut' | 'iron'; attempts: number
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

async function picture(photo: Buffer, { turn, box: [left, top, right, bottom] }: FoundItem, alone: boolean) {
  if (alone) return turn ? sharp(photo).rotate(turn).jpeg({ quality: 92 }).toBuffer() : undefined
  const { width, height } = await sharp(photo).metadata()
  const x = Math.floor(left * width / 1000), y = Math.floor(top * height / 1000)
  return sharp(photo).extract({
    left: x, top: y, width: Math.ceil(right * width / 1000) - x, height: Math.ceil(bottom * height / 1000) - y,
  }).rotate(turn).jpeg({ quality: 92 }).toBuffer()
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

  const row = db.prepare('SELECT image,list,tags FROM items WHERE visitor=? AND id=?').get(visitor, item)!
  const garment = store.read(row.image as string)
  if (job.kind === 'read') {
    const found = await stylist.readItems(garment, row.list === 'closet' && !row.tags)
    const pictures = await Promise.all(found.map(each => picture(garment, each, found.length === 1)))
    return () => saveFound(store, visitor, item!, found.map((each, i) => ({ ...each, picture: pictures[i] })))
  }

  const { name, category } = items(store, visitor, item!)[0]!
  if (job.kind === 'cut' || job.kind === 'iron') {
    const picture = await (job.kind === 'cut' ? tryOn.cutOut(garment, category) : tryOn.iron(garment, { name, category }))
    return () => { if (picture) saveClean(store, visitor, item!, picture) }
  }

  const base = photos(store, visitor).find(p => p.id === photo)!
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
    const work = () => prepare(services, job)
    const save = await (kind === 'cut' ? work() : store.budget.run(visitor, kind, work))
    store.transaction(() => {
      if (!current(store, job)) return
      save()
      store.db.prepare("UPDATE jobs SET status='ready' WHERE visitor=? AND id=?").run(visitor, id)
      if (kind === 'base' || kind === 'read') queueLayers(store, visitor)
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
      // Looking again at an item we already know must never make it unusable.
      const known = kind === 'read' && store.db.prepare('SELECT 1 FROM items WHERE visitor=? AND id=? AND tags IS NOT NULL')
        .get(visitor, job.item)
      if (known) {
        store.db.prepare("UPDATE jobs SET status='ready' WHERE visitor=? AND id=?").run(visitor, id)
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

// Measured on the live server with some room to spare.
const seconds = { base: 24, read: 4, layer: 11 }

export function waitSeconds(store: Store, visitor: string) {
  if (!store.budget.available(visitor)) return 0
  const rows = store.db.prepare(`SELECT kind,visitor=? mine,count(*) n FROM jobs
    WHERE status IN ('waiting','working') AND kind IN ('base','read','layer') GROUP BY 1,2`).all(visitor)
  const count = (kind: string, mine: number) => Number(rows.find(r => r.kind === kind && r.mine === mine)?.n ?? 0)
  const base = count('base', 1), reads = count('read', 1)
  let layers = count('layer', 1)
  if (base || (reads && photos(store, visitor).some(p => p.base))) {
    const unmade = store.db.prepare(`SELECT count(*) n FROM items i WHERE visitor=? AND coalesce(category,'') NOT IN ('bag','accessory')
      AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.visitor=i.visitor AND j.item=i.id
        AND (j.kind='layer' OR (j.kind='read' AND j.status='failed')))`).get(visitor)!
    layers += Number(unmade.n)
  }
  const mine = Math.max(base * seconds.base, Math.ceil(reads / 2) * seconds.read) + Math.ceil(layers / 2) * seconds.layer
  if (!mine) return 0
  // Everyone shares three slots.
  return mine + Math.round((count('base', 0) * seconds.base + count('layer', 0) * seconds.layer) / 3)
}

export function createWorker(services: Services, retryMs = 2000) {
  const { db, budget } = services.store
  // Cancelled jobs still occupy a slot until the underlying call finishes.
  const active = new Map<Job, Promise<void>>()
  let timer: NodeJS.Timeout | undefined

  function tick() {
    if (active.size >= 3) return
    const waiting = db.prepare(`
      SELECT id,visitor,kind,photo,item,version,attempts FROM jobs WHERE status='waiting' AND due<=? ORDER BY kind='iron',id
    `).all(Date.now()) as Job[]
    const blocked = new Set<string>()
    for (const job of waiting) {
      const running = [...active.keys()]
      if (running.filter(j => j.visitor === job.visitor).length >= 2) continue
      if (job.kind === 'base' && running.some(j => j.kind === 'base')) continue
      const key = job.visitor + ':' + job.kind
      if (blocked.has(key)) continue
      if (job.kind !== 'cut' && !budget.available(job.visitor, job.kind)) {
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
