import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { Landing } from '../Landing.tsx'

afterEach(() => vi.unstubAllGlobals())

it.each([null, '0', 'true', '1'])('shows a closet link only for a started visit (flag %s)', flag => {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'swish-started' ? flag : null })
  const page = renderToStaticMarkup(<Landing />)
  expect(page.includes('href="/today"')).toBe(flag === '1')
  expect(page.includes('Open my closet')).toBe(flag === '1')
})

it('keeps both ways to start and the privacy link available when storage is blocked', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error('Storage disabled') } })
  const page = renderToStaticMarkup(<Landing />)
  expect(page).not.toContain('href="/today"')
  expect(page.match(/href="\/start\/photo"/g)).toHaveLength(2)
  expect(page).toContain('href="/privacy"')
})
