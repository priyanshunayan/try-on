import type { ApiError } from '../shared/types.ts'
import type { SpendKind } from './contracts.ts'
import type { Store } from './store.ts'

export class RequestError extends Error {
  statusCode: number
  code: ApiError['code']
  constructor(message: string, status = 400, code: ApiError['code'] = 'bad_request') {
    super(message)
    this.statusCode = status
    this.code = code
  }
}

export function missing(): never {
  throw new RequestError('We couldn’t find that.', 404, 'not_found')
}

export function checkBudget(store: Store, visitor: string, kind: SpendKind) {
  if (!store.budget.available(visitor, kind)) {
    throw new RequestError('We’ve reached today’s limit. Please try again tomorrow.', 429, 'limit')
  }
}

// Only accept route templates or job kinds. Provider errors may echo credentials or payloads.
export function logFailure(source: { route: string } | { job: SpendKind | 'cut' }, attempt: number, error: unknown) {
  const message = error instanceof Error ? error.message : 'Unknown failure'
  const firstLine = message.split(/[\r\n]/, 1)[0]!
  const sensitive = /https?:\/\/|\/open\/|data:|<Buffer|\b(?:cookie|authorization|bearer|token|payload|api[_ -]?key|base64)\b|body\s*[:=]|swish=|sk-|[{\[]|[a-z0-9+/_=-]{32,}/i
  const key = process.env.OPENAI_API_KEY
  const safe = key && firstLine.includes(key) ? '[redacted]' : firstLine.split(sensitive, 1)[0]!.trim()
  console.error(JSON.stringify({ ...source, attempt, message: safe.slice(0, 240) || '[redacted]' }))
}
