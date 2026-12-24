import { spawn } from 'node:child_process'
import { createServer } from 'vite'

const target = 'http://127.0.0.1:' + (process.env.PORT || 8080)
const web = await createServer({
  configLoader: 'native',
  server: { strictPort: true, proxy: { '/api': { target }, '/open': { target } } },
})
await web.listen()
const server = spawn(process.execPath, ['--watch', 'server/index.ts'], { stdio: 'inherit' })
console.log('Open ' + web.resolvedUrls!.local[0])

function stop() {
  if (server.exitCode === null && !server.signalCode) server.kill('SIGTERM')
  void web.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
server.once('exit', code => {
  process.exitCode = code ?? 0
  void web.close()
})
