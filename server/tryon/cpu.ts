import { fork, type ChildProcess } from 'node:child_process'
import { UserFacingError } from '../contracts.ts'
import type { Jobs } from './worker.ts'

let worker: ChildProcess | undefined
let idle = Promise.resolve()

function start() {
  // Isolate inference and pixel loops from HTTP. Avoid retaining large native allocations between jobs.
  const child = fork(new URL('./worker.ts', import.meta.url), {
    serialization: 'advanced', execArgv: ['--expose-gc', '--memory-saver-mode'],
    // The worker needs no secrets.
    env: { ...process.env, OPENAI_API_KEY: undefined, VIPS_CONCURRENCY: '1', UV_THREADPOOL_SIZE: '1', MallocSpaceEfficient: '1' },
  })
  child.unref()
  child.once('exit', () => { if (worker === child) worker = undefined })
  return child
}

type Reply<T> = { result: T } | { problem: string } | { error: Error }

async function dispatch<T>(job: keyof Jobs, input: object) {
  const child = worker ??= start()
  child.channel?.ref()
  const { promise, resolve, reject } = Promise.withResolvers<Reply<T>>()
  // One stuck photo must not block everyone else's. The next job starts a new worker.
  const stuck = setTimeout(() => child.kill('SIGKILL'), 180_000)
  const exited = () => reject(new Error('Image worker exited'))
  child.once('message', resolve)
  child.once('error', reject)
  child.once('exit', exited)
  try {
    child.send({ job, input })
    const message = await promise
    if ('problem' in message) throw new UserFacingError(message.problem)
    if ('error' in message) throw message.error
    return message.result
  } finally {
    clearTimeout(stuck)
    child.off('message', resolve)
    child.off('error', reject)
    child.off('exit', exited)
    child.channel?.unref()
  }
}

// Only one message in flight. Network waits happen outside this queue.
export function pixels<K extends keyof Jobs>(job: K, input: Parameters<Jobs[K]>[0]) {
  const result = idle.then(() => dispatch<Awaited<ReturnType<Jobs[K]>>>(job, input))
  idle = result.then(() => {}, () => {})
  return result
}
