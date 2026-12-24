import { cpSync, linkSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'

const destination = process.argv[2]
if (!destination) throw new Error('Usage: npm run backup -- <backup directory>')

const data = resolve(process.env.DATA_DIR || './data')
const root = resolve(destination)
const database = join(data, 'swish.sqlite')
const files = join(data, 'files')
const name = 'swish-' + new Date().toISOString().replaceAll(':', '-')
const pattern = /^swish-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z$/

async function snapshot(folder: string, pinned: string) {
  // SQLite backup needs its own connection outside the write transaction.
  using source = new DatabaseSync(database, { readOnly: true })
  using lock = new DatabaseSync(database)
  lock.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
  await backup(source, join(folder, 'swish.sqlite'))
  // Store never rewrites a file. Pin this set, then release the lock before copying.
  for (const file of readdirSync(files)) linkSync(join(files, file), join(pinned, file))
}

mkdirSync(root, { recursive: true, mode: 0o700 })
const staging = mkdtempSync(join(root, '.swish-'))
try {
  const pinned = mkdtempSync(join(data, '.backup-'))
  try {
    await snapshot(staging, pinned)
    cpSync(pinned, join(staging, 'files'), { recursive: true })
  } finally {
    rmSync(pinned, { recursive: true, force: true })
  }
  renameSync(staging, join(root, name))
} catch (error) {
  rmSync(staging, { recursive: true, force: true })
  throw error
}

const copies = readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && pattern.test(entry.name))
  .map(entry => entry.name).sort().reverse()
for (const old of copies.slice(7)) rmSync(join(root, old), { recursive: true })
console.log('Backup saved in ' + join(root, name))
