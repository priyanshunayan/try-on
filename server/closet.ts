import { randomUUID } from 'node:crypto'
import type { BodyPhoto, Item, ItemList, ItemTags, WorkStatus } from '../shared/types.ts'
import type { FoundItem } from './contracts.ts'
import type { Store } from './store.ts'

const url = (name: string) => '/api/files/' + name

type Photo = {
  id: string; input: string | null; base: string | null; reference: string | null
  meta: string | null; top: string; bottom: string; shoes: string
  status: WorkStatus; problem: string | null
}

export function photos(store: Store, visitor: string) {
  return store.db.prepare(`
    SELECT p.*, j.status, j.problem FROM photos p
    JOIN jobs j ON j.visitor=p.visitor AND j.photo=p.id AND j.kind='base'
    WHERE p.visitor=? ORDER BY j.id DESC
  `).all(visitor) as Photo[]
}

export function bodyPhoto(store: Store, visitor: string): BodyPhoto | null {
  const rows = photos(store, visitor)
  const latest = rows[0]
  if (!latest) return null
  const ready = rows.find(p => p.base)
  const photo: BodyPhoto = { id: latest.id, status: latest.status }
  if (latest.problem) photo.problem = latest.problem
  if (ready?.base) {
    photo.baseUrl = url(ready.base)
    photo.defaults = { top: url(ready.top), bottom: url(ready.bottom), shoes: url(ready.shoes) }
  }
  return photo
}

export function deletePhoto(store: Store, visitor: string, photo: Photo) {
  const layers = store.db.prepare('SELECT image,clip FROM layers WHERE visitor=? AND photo=?').all(visitor, photo.id)
  for (const row of layers) store.discard(row.image as string, row.clip as string | null)
  store.discard(photo.input, photo.base, photo.reference, photo.top, photo.bottom, photo.shoes)
  store.db.prepare('DELETE FROM photos WHERE visitor=? AND id=?').run(visitor, photo.id)
}

export function addPhoto(store: Store, visitor: string, image: Buffer) {
  return store.transaction(() => {
    for (const old of photos(store, visitor)) if (!old.base) deletePhoto(store, visitor, old)
    store.db.prepare("DELETE FROM jobs WHERE visitor=? AND kind='layer' AND status IN ('waiting','working')").run(visitor)
    const id = randomUUID()
    store.db.prepare('INSERT INTO photos(visitor,id,input) VALUES (?,?,?)').run(visitor, id, store.save(image, 'jpg'))
    store.db.prepare("INSERT INTO jobs(visitor,kind,photo) VALUES (?,'base',?)").run(visitor, id)
    return bodyPhoto(store, visitor)!
  })
}

// Queue once, whichever finishes last (the read or the base).
export function queueLayers(store: Store, visitor: string) {
  store.db.prepare(`
    INSERT INTO jobs(visitor,kind,item,version,photo)
    SELECT i.visitor,'layer',i.id,i.version,p.id FROM items i
    JOIN photos p ON i.visitor=p.visitor AND p.base IS NOT NULL
    WHERE i.visitor=? AND i.tags IS NOT NULL AND i.category NOT IN ('bag','accessory')
      AND NOT EXISTS (SELECT 1 FROM jobs WHERE visitor=? AND kind='base' AND status IN ('waiting','working'))
    ON CONFLICT(visitor,item,kind) DO NOTHING
  `).run(visitor, visitor)
}

type ItemRow = Pick<Item, 'id' | 'createdAt' | 'list' | 'reading'> & {
  tags: string | null; category: Item['category'] | null; name: string | null
  image: string; clean: string | null; tidying: number; inWash: number; status: WorkStatus | null; layer: string | null; clip: string | null
  problem: string | null
}

export function items(store: Store, visitor: string, id?: string): Item[] {
  const rows = store.db.prepare(`
    SELECT i.*,r.status reading,j.status,l.image layer,l.clip,coalesce(r.problem,j.problem) problem,
      EXISTS (SELECT 1 FROM jobs t WHERE t.visitor=i.visitor AND t.item=i.id AND t.kind IN ('cut','iron')
        AND t.status IN ('waiting','working')) tidying
    FROM items i JOIN jobs r ON r.visitor=i.visitor AND r.item=i.id AND r.kind='read'
    LEFT JOIN jobs j ON j.visitor=i.visitor AND j.item=i.id AND j.kind='layer'
    LEFT JOIN layers l ON l.visitor=i.visitor AND l.item=i.id
    WHERE i.visitor=? AND (? IS NULL OR i.id=?) ORDER BY i.rowid DESC
  `).all(visitor, id ?? null, id ?? null) as ItemRow[]
  return rows.map(row => {
    const tags: ItemTags = row.tags ? JSON.parse(row.tags) : {
      name: 'New item', category: 'top', colours: [], pattern: 'plain', formality: 3, warmth: 3,
    }
    const layer: Item['layer'] = { status: row.status ?? 'none' }
    if (row.layer) layer.url = url(row.layer)
    if (row.clip) layer.clipUrl = url(row.clip)
    return {
      ...tags, name: row.name ?? tags.name, category: row.category ?? tags.category,
      id: row.id, createdAt: row.createdAt, list: row.list, inWash: !!row.inWash,
      photoUrl: url(row.clean ?? row.image), reading: row.reading, layer,
      ...(row.clean && { cutOut: true }), ...(row.tidying && { tidying: true }),
      ...(row.problem && { problem: row.problem }),
    }
  })
}

function deleteLayer(store: Store, visitor: string, id: string) {
  const row = store.db.prepare('SELECT image,clip FROM layers WHERE visitor=? AND item=?').get(visitor, id)
  if (row) store.discard(row.image as string, row.clip as string | null)
  store.db.prepare('DELETE FROM layers WHERE visitor=? AND item=?').run(visitor, id)
  store.db.prepare("DELETE FROM jobs WHERE visitor=? AND item=? AND kind='layer'").run(visitor, id)
}

function removeFromOutfits(store: Store, visitor: string, id: string) {
  const affected = store.db.prepare(`
    SELECT id,itemIds,saved,wornOn FROM outfits
    WHERE visitor=? AND EXISTS (SELECT 1 FROM json_each(itemIds) WHERE value=?)
  `).all(visitor, id)
  for (const row of affected) {
    const ids: string[] = JSON.parse(row.itemIds as string)
    const rest = ids.filter(item => item !== id)
    const key = JSON.stringify(rest.toSorted())
    // Two outfits can become the same set after an item is removed.
    const merged = store.db.prepare(`
      UPDATE outfits SET saved=max(saved,?),wornOn=coalesce(max(coalesce(wornOn,''),?),wornOn)
      WHERE visitor=? AND itemSet=?
    `).run(row.saved!, row.wornOn!, visitor, key)
    if (merged.changes || !rest.length) {
      store.db.prepare('DELETE FROM outfits WHERE visitor=? AND id=?').run(visitor, row.id!)
    } else {
      store.db.prepare('UPDATE outfits SET itemSet=?,itemIds=? WHERE visitor=? AND id=?')
        .run(key, JSON.stringify(rest), visitor, row.id!)
    }
  }
}

export function deleteItem(store: Store, visitor: string, id: string) {
  const row = store.db.prepare('SELECT image,clean FROM items WHERE visitor=? AND id=?').get(visitor, id)
  if (!row) return false
  store.discard(row.image as string, row.clean as string | null)
  deleteLayer(store, visitor, id)
  removeFromOutfits(store, visitor, id)
  store.db.prepare('DELETE FROM items WHERE visitor=? AND id=?').run(visitor, id)
  return true
}

function clearChecking(store: Store, visitor: string) {
  const old = store.db.prepare("SELECT id FROM items WHERE visitor=? AND list='checking'").get(visitor)
  if (old) deleteItem(store, visitor, old.id as string)
}

export function addItem(store: Store, visitor: string, image: Buffer, list: ItemList) {
  return store.transaction(() => {
    if (list === 'checking') clearChecking(store, visitor)
    const id = randomUUID()
    store.db.prepare('INSERT INTO items(visitor,id,list,image,createdAt) VALUES (?,?,?,?,?)')
      .run(visitor, id, list, store.save(image, 'jpg'), Date.now())
    store.db.prepare("INSERT INTO jobs(visitor,kind,item) VALUES (?,'read',?)").run(visitor, id)
    return items(store, visitor, id)[0]!
  })
}

/** Saves what the reader found. A screenshot of past orders becomes one item per picture. */
export function saveFound(store: Store, visitor: string, id: string, found: (FoundItem & { picture?: Buffer })[]) {
  const row = store.db.prepare('SELECT image,list,createdAt FROM items WHERE visitor=? AND id=?').get(visitor, id)!
  for (const [index, { tags, studio, picture }] of found.entries()) {
    const item = index ? randomUUID() : id
    const image = picture ? store.save(picture, 'jpg') : row.image!
    if (index) {
      store.db.prepare('INSERT INTO items(visitor,id,list,image,createdAt) VALUES (?,?,?,?,?)')
        .run(visitor, item, row.list!, image, row.createdAt!)
      store.db.prepare("INSERT INTO jobs(visitor,kind,item,status) VALUES (?,'read',?,'ready')").run(visitor, item)
    }
    store.db.prepare('UPDATE items SET image=?,tags=?,category=coalesce(category,?) WHERE visitor=? AND id=?')
      .run(image, JSON.stringify(tags), tags.category, visitor, item)
    const queue = store.db.prepare('INSERT INTO jobs(visitor,kind,item,status) VALUES (?,?,?,?) ON CONFLICT DO NOTHING')
    queue.run(visitor, 'cut', item, 'waiting')
    // Ironing costs money, so something in a shop is only ironed once it joins the closet.
    if (!studio) queue.run(visitor, 'iron', item, row.list === 'closet' ? 'waiting' : 'held')
  }
  if (found[0]?.picture) store.discard(row.image as string)
}

/** The best picture of an item there is so far. */
export function itemPicture(store: Store, visitor: string, id: string) {
  return store.db.prepare('SELECT coalesce(clean,image) picture FROM items WHERE visitor=? AND id=?').get(visitor, id)!.picture as string
}

export function saveClean(store: Store, visitor: string, id: string, picture: Buffer) {
  const row = store.db.prepare('SELECT clean FROM items WHERE visitor=? AND id=?').get(visitor, id)!
  store.discard(row.clean as string | null)
  store.db.prepare('UPDATE items SET clean=? WHERE visitor=? AND id=?').run(store.save(picture), visitor, id)
}

// The category decides which part of a photo to keep. An ironed picture is already right.
function cutAgain(store: Store, visitor: string, id: string) {
  const { db } = store
  if (db.prepare("SELECT 1 FROM jobs WHERE visitor=? AND item=? AND kind='iron' AND status='ready'").get(visitor, id)) return
  const { changes } = db.prepare("DELETE FROM jobs WHERE visitor=? AND item=? AND kind='cut'").run(visitor, id)
  if (changes) db.prepare("INSERT INTO jobs(visitor,kind,item) VALUES (?,'cut',?)").run(visitor, id)
}

export type Changes = Partial<Pick<Item, 'name' | 'category' | 'list' | 'inWash'>>

export function editItem(store: Store, visitor: string, item: Item, changes: Changes) {
  return store.transaction(() => {
    const changed = changes.category !== undefined && changes.category !== item.category
    if (changes.list === 'checking' && item.list !== 'checking') clearChecking(store, visitor)
    if (changed) deleteLayer(store, visitor, item.id)
    store.db.prepare(`
      UPDATE items SET name=coalesce(?,name), category=coalesce(?,category),
        list=?, inWash=?, version=version+? WHERE visitor=? AND id=?
    `).run(changes.name ?? null, changes.category ?? null, changes.list ?? item.list,
      Number(changes.inWash ?? item.inWash), Number(changed), visitor, item.id)
    if (changes.list === 'closet') {
      store.db.prepare("UPDATE jobs SET status='waiting' WHERE visitor=? AND item=? AND kind='iron' AND status='held'")
        .run(visitor, item.id)
    }
    if (changed) {
      cutAgain(store, visitor, item.id)
      queueLayers(store, visitor)
    }
    return items(store, visitor, item.id)[0]!
  })
}
