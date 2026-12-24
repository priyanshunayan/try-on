import { AsyncLocalStorage } from 'node:async_hooks'
import type { DatabaseSync } from 'node:sqlite'
import type { OnSpend, SpendKind } from './contracts.ts'

const reserve = { read: 2000, style: 15000, base: 35000, layer: 40000, iron: 35000 }
const today = () => new Date().toISOString().slice(0, 10)

export class Budget {
  private db: DatabaseSync
  private limit: number
  private reserved = 0
  private current = new AsyncLocalStorage<{ visitor: string; remaining: number }>()

  constructor(db: DatabaseSync, dailyAiUsd: number) {
    if (!Number.isFinite(dailyAiUsd) || dailyAiUsd < 0) throw new Error('Invalid DAILY_AI_USD')
    this.db = db
    this.limit = Math.round(dailyAiUsd * 1e6)
  }

  available(visitor: string, kind?: SpendKind) {
    const day = today()
    const spent = this.db.prepare('SELECT coalesce(sum(micros),0) total FROM spend WHERE day=?').get(day)!
    const left = this.limit - Number(spent.total) - this.reserved
    if (kind === 'style') {
      const asked = this.db.prepare("SELECT count(*) n FROM spend WHERE day=? AND visitor=? AND started=1 AND kind='style'").get(day, visitor)!
      return left >= reserve.style && Number(asked.n) < 100
    }
    const jobs = this.db.prepare("SELECT count(*) n FROM spend WHERE day=? AND visitor=? AND started=1 AND kind IN ('base','layer','iron')").get(day, visitor)!
    // Reading an item costs almost nothing, so only image jobs count towards a visitor's 100 a day.
    if (left < reserve.read || (kind !== 'read' && Number(jobs.n) >= 100)) return false
    if (kind) return left >= reserve[kind]
    const waiting = this.db.prepare("SELECT DISTINCT kind FROM jobs WHERE visitor=? AND status='waiting' AND kind!='cut'").all(visitor)
    return waiting.every(row => left >= reserve[row.kind as SpendKind])
  }

  onSpend: OnSpend = (kind, usd) => {
    const job = this.current.getStore()
    const micros = Math.round(usd * 1e6)
    this.db.prepare('INSERT INTO spend VALUES (?,?,?,0,?)').run(today(), job?.visitor ?? null, kind, micros)
    if (job) {
      const covered = Math.min(micros, job.remaining)
      job.remaining -= covered
      this.reserved -= covered
    }
  }

  // Admission and reservation run synchronously before yielding to another request.
  async run<T>(visitor: string, kind: SpendKind, work: () => Promise<T>) {
    const job = { visitor, remaining: reserve[kind] }
    this.db.prepare('INSERT INTO spend VALUES (?,?,?,1,0)').run(today(), visitor, kind)
    this.reserved += job.remaining
    try {
      return await this.current.run(job, work)
    } finally {
      this.reserved -= job.remaining
      job.remaining = 0
    }
  }
}
