import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildApp } from './app.ts'
import { createFakeStylist, createFakeTryOn } from './fakes.ts'
import { createWorker } from './jobs.ts'
import { Store } from './store.ts'

const env = process.env
const dataDir = resolve(env.DATA_DIR || './data')
const store = new Store(dataDir, Number(env.DAILY_AI_USD ?? 10))
const ai = { apiKey: env.OPENAI_API_KEY ?? '', onSpend: store.budget.onSpend }
const fake = env.SWISH_FAKE_AI === '1'
const stylist = fake ? createFakeStylist() : (await import('./ai/index.ts')).createStylist(ai)
const tryOn = fake ? createFakeTryOn() : (await import('./tryon/index.ts')).createTryOn({
  ...ai, modelDir: join(dataDir, 'models'),
})
const services = { store, stylist, tryOn }
const config = {
  production: env.NODE_ENV === 'production',
  distDir: existsSync('dist/index.html') ? resolve('dist') : undefined,
}
const app = buildApp({ ...services, config })
const worker = createWorker(services)

app.addHook('onClose', async () => {
  await worker.stop()
  store.close()
})
process.once('SIGTERM', () => void app.close())
process.once('SIGINT', () => void app.close())
await app.listen({ host: '0.0.0.0', port: Number(env.PORT || 8080) })
worker.start()
