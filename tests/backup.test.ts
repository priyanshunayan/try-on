import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect } from 'vitest'
import { Store } from '../server/store.ts'

test('a backup restores committed WAL changes and independent files, and keeps seven copies', () => {
  const root = mkdtempSync(join(tmpdir(), 'swish-backup-'))
  const live = join(root, 'data')
  const dest = join(root, 'copies')
  const store = new Store(live)
  try {
    mkdirSync(join(dest, 'other'), { recursive: true })
    const snapshot = () => execFileSync(process.execPath, ['scripts/backup.ts', dest],
      { env: { ...process.env, DATA_DIR: live } })
    snapshot()
    const first = readdirSync(dest).find(name => name.startsWith('swish-'))!
    store.db.prepare('INSERT INTO visitors(id) VALUES (?)').run('one')
    const file = store.transaction(() => store.save(Buffer.from('sample')))
    for (let i = 0; i < 7; i++) snapshot()
    store.transaction(() => store.discard(file))

    const copies = readdirSync(dest).filter(name => name.startsWith('swish-'))
    expect(copies).toHaveLength(7)
    expect(copies).not.toContain(first)
    expect(existsSync(join(dest, 'other'))).toBe(true)
    const restored = new Store(join(dest, copies[0]!))
    try {
      expect(restored.db.prepare('SELECT id FROM visitors').get()?.id).toBe('one')
      expect(restored.read(file).toString()).toBe('sample')
    } finally {
      restored.close()
    }
  } finally {
    store.close()
    rmSync(root, { recursive: true, force: true })
  }
})
