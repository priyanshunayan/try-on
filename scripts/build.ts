import { build, loadEnv } from 'vite'

if (!loadEnv('production', 'web').VITE_CONTACT_EMAIL?.trim()) {
  console.warn('Warning: VITE_CONTACT_EMAIL is missing. /privacy will have no deletion contact address.')
}
await build({ configLoader: 'native' })
