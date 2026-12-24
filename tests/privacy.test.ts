import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { Privacy } from '../web/src/screens/Privacy.tsx'

afterEach(() => vi.unstubAllEnvs())

it('offers deletion by email when a public address is configured', () => {
  vi.stubEnv('VITE_CONTACT_EMAIL', ' help@example.org ')
  const page = renderToStaticMarkup(createElement(Privacy))
  expect(page).toContain('href="mailto:help@example.org">help@example.org</a>')
})

it('keeps deletion instructions without a blank or invented address', () => {
  vi.stubEnv('VITE_CONTACT_EMAIL', ' ')
  const page = renderToStaticMarkup(createElement(Privacy))
  expect(page).toContain('delete your photos and outfits')
  expect(page).not.toMatch(/mailto:|@/)
})
