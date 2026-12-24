import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Budget } from './budget.ts'

const schema = `
  CREATE TABLE visitors(id TEXT PRIMARY KEY, linkHash TEXT UNIQUE);
  CREATE TABLE sessions(
    hash TEXT PRIMARY KEY, visitor TEXT NOT NULL REFERENCES visitors, expires INTEGER NOT NULL
  );
  CREATE TABLE photos(
    visitor TEXT NOT NULL REFERENCES visitors, id TEXT NOT NULL, input TEXT,
    base TEXT, reference TEXT, meta TEXT, top TEXT, bottom TEXT, shoes TEXT,
    PRIMARY KEY(visitor,id)
  );
  CREATE TABLE items(
    visitor TEXT NOT NULL REFERENCES visitors, id TEXT NOT NULL, image TEXT NOT NULL,
    list TEXT NOT NULL, inWash INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL,
    name TEXT, category TEXT, tags TEXT, version INTEGER NOT NULL DEFAULT 1, clean TEXT,
    PRIMARY KEY(visitor,id)
  );
  CREATE UNIQUE INDEX checking ON items(visitor) WHERE list='checking';
  CREATE TABLE layers(
    visitor TEXT NOT NULL, item TEXT NOT NULL, photo TEXT NOT NULL, image TEXT NOT NULL, clip TEXT,
    PRIMARY KEY(visitor,item),
    FOREIGN KEY(visitor,item) REFERENCES items ON DELETE CASCADE,
    FOREIGN KEY(visitor,photo) REFERENCES photos ON DELETE CASCADE
  );
  CREATE TABLE outfits(
    visitor TEXT NOT NULL REFERENCES visitors, id TEXT NOT NULL, itemSet TEXT NOT NULL,
    itemIds TEXT NOT NULL, occasion TEXT NOT NULL, reason TEXT NOT NULL, saved INTEGER NOT NULL, wornOn TEXT,
    PRIMARY KEY(visitor,id), UNIQUE(visitor,itemSet)
  );
  CREATE TABLE jobs(
    id INTEGER PRIMARY KEY AUTOINCREMENT, visitor TEXT NOT NULL REFERENCES visitors,
    kind TEXT NOT NULL, photo TEXT, item TEXT, version INTEGER,
    status TEXT NOT NULL DEFAULT 'waiting', problem TEXT,
    attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(visitor,photo) REFERENCES photos ON DELETE CASCADE,
    FOREIGN KEY(visitor,item) REFERENCES items ON DELETE CASCADE,
    UNIQUE(visitor,item,kind)
  );
  CREATE INDEX pending ON jobs(status,due);
  CREATE INDEX photoJobs ON jobs(visitor,photo);
  CREATE TABLE spend(day TEXT NOT NULL, visitor TEXT REFERENCES visitors, kind TEXT NOT NULL,
    started INTEGER NOT NULL, micros INTEGER NOT NULL);
  CREATE INDEX daily ON spend(day,visitor);
  PRAGMA user_version=3;
`

// Version 2 adds item pictures without a background. Reading a photo again finds what needs turning or ironing.
const addCleanPictures = `
  ALTER TABLE items ADD COLUMN clean TEXT;
  UPDATE jobs SET status='waiting',attempts=0,due=0 WHERE kind='read' AND status='ready';
  PRAGMA user_version=3;
`

// Version 3 irons items that came from "Should I buy this?". Version 2 forgot them.
const ironBoughtItems = `
  UPDATE jobs SET status='waiting',attempts=0,due=0 WHERE kind='read' AND status='ready'
    AND NOT EXISTS (SELECT 1 FROM jobs i WHERE i.visitor=jobs.visitor AND i.item=jobs.item AND i.kind='iron');
  PRAGMA user_version=3;
`

export class Store {
  db: DatabaseSync
  files: string
  budget: Budget
  private created: string[] = []
  private obsolete: string[] = []

  constructor(dataDir: string, dailyAiUsd = 10) {
    this.files = join(dataDir, 'files')
    mkdirSync(this.files, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(join(dataDir, 'swish.sqlite'))
    this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON')
    const version = this.db.prepare('PRAGMA user_version').get()!.user_version
    if (version === 0) this.transaction(() => this.db.exec(schema))
    else if (version === 1) this.transaction(() => this.db.exec(addCleanPictures))
    else if (version === 2) this.transaction(() => this.db.exec(ironBoughtItems))
    else if (version !== 3) throw new Error('Unsupported Swish database version')
    this.budget = new Budget(this.db, dailyAiUsd)
  }

  // Keep the original files until their replacements have committed.
  transaction<T>(change: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    this.created = []
    this.obsolete = []
    let result: T
    try {
      result = change()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      this.remove(this.created)
      throw error
    }
    this.remove(this.obsolete)
    return result
  }

  private remove(names: string[]) {
    for (const name of names) rmSync(join(this.files, name), { force: true })
  }

  save(buffer: Buffer, extension = 'webp') {
    const name = randomUUID() + '.' + extension
    this.created.push(name)
    writeFileSync(join(this.files, name), buffer, { flag: 'wx', mode: 0o600 })
    return name
  }

  discard(...names: (string | null)[]) {
    for (const name of names) if (name) this.obsolete.push(name)
  }

  read(name: string) {
    return readFileSync(join(this.files, name))
  }

  owns(visitor: string, name: string) {
    return !!this.db.prepare(`
      SELECT 1 FROM items WHERE visitor=? AND ? IN (image,clean)
      UNION ALL SELECT 1 FROM layers WHERE visitor=? AND ? IN (image,clip)
      UNION ALL SELECT 1 FROM photos WHERE visitor=? AND ? IN (base,top,bottom,shoes)
      LIMIT 1
    `).get(visitor, name, visitor, name, visitor, name)
  }

  close() {
    this.db.close()
  }
}
