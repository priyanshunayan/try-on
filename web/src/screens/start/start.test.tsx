import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { Router } from 'wouter'
import { useSwish, type Item, type State } from '../../kit/index.ts'
import { AddClothes } from '../AddClothes.tsx'
import { AddPhoto } from '../AddPhoto.tsx'
import { missingClothes, uploadQueue } from './uploads.ts'
import { markStarted } from './visit.tsx'

vi.mock('../../kit/state.ts', async original => ({
  ...await original<typeof import('../../kit/state.ts')>(), useSwish: vi.fn(),
}))

const top: Item = {
  id: '1', category: 'top', name: 'Shirt', reading: 'ready', layer: { status: 'none' },
  photoUrl: '/api/files/shirt.jpg', list: 'closet', inWash: false, createdAt: 0,
  colours: [], pattern: 'plain', formality: 2, warmth: 2,
}
const bottom: Item = { ...top, id: '2', category: 'bottom', name: 'Jeans' }

function visit(path: string, state: Partial<State> = {}) {
  vi.mocked(useSwish).mockReturnValue({
    state: { items: [], outfits: [], photo: null, aiAvailable: true, waitSeconds: 0, ...state },
    loading: false, problem: null, refresh: vi.fn(), update: vi.fn(),
  })
  return renderToStaticMarkup(<Router ssrPath={path}>
    {path.startsWith('/start/photo') ? <AddPhoto /> : <AddClothes />}
  </Router>)
}

afterEach(() => vi.unstubAllGlobals())

it('ignores placeholder categories, unowned items and laundry, but does not wait for previews', () => {
  const unusable: Item[] = [
    { ...top, reading: 'waiting' }, { ...top, reading: 'failed' }, { ...top, inWash: true },
    { ...top, list: 'checking' }, { ...top, list: 'wishlist' },
  ]
  expect(missingClothes(unusable)).toBe('Add a top and bottom, or a dress.')
  expect(missingClothes([...unusable, bottom])).toBe('Add a top or a dress.')
  expect(missingClothes([top])).toBe('Add bottoms or a dress.')
  expect(missingClothes([top, { ...bottom, layer: { status: 'failed' } }])).toBe('')
  expect(missingClothes([{ ...top, category: 'dress', layer: { status: 'working' } }])).toBe('')
})

it('shares three slots across batches and drops unsent files on departure', async () => {
  const queue = uploadQueue()
  const jobs = Array.from({ length: 6 }, () => Promise.withResolvers<void>())
  const started: number[] = []
  jobs.forEach((job, index) => queue.add(() => {
    started.push(index)
    return job.promise
  }))
  expect(started).toEqual([0, 1, 2])
  jobs[1]!.resolve()
  await jobs[1]!.promise
  expect(started).toEqual([0, 1, 2, 3])
  queue.clear()
  jobs.forEach(job => job.resolve())
  await Promise.all(jobs.map(job => job.promise))
  expect(started).toEqual([0, 1, 2, 3])
})

it('shows the latest photo failure even when the previous base still exists, plus item recovery', () => {
  const page = visit('/start/clothes', {
    photo: { id: '2', status: 'failed', baseUrl: '/api/files/old.webp', problem: 'Your face is too small.' },
    items: [{ ...top, reading: 'failed', problem: 'Choose a photo with one item.' }],
  })
  expect(page).toContain('Your face is too small.')
  expect(page).toContain('Choose another photo')
  expect(page).toContain('Choose a photo with one item.')
  expect(page).toContain('Try again')
  expect(page).toContain('Remove')
})

it.each(['today', 'closet'])('offers a way back to %s without requiring an outfit', from => {
  expect(visit('/start/photo?from=' + from)).toContain('aria-label="Close"')
  const page = visit('/start/clothes?from=' + from)
  expect(page).toContain('aria-label="Close"')
  expect(page).toContain('>Done<')
  expect(page).not.toContain('Show me an outfit')
})

it('shows a busy button, the time left and that closing is safe while clothes are being read', () => {
  const page = visit('/start/clothes', { items: [{ ...top, reading: 'working' }], waitSeconds: 37 })
  expect(page).toContain('Getting clothes ready…')
  expect(page).toContain('aria-busy="true"')
  expect(page).toContain('about 40 seconds')
  expect(page).toContain('You can close Swish.')
  const limit = visit('/start/clothes', { items: [{ ...top, reading: 'waiting' }], aiAvailable: false })
  expect(limit).toContain('tomorrow')
  expect(limit).not.toContain('Getting clothes ready…')
  const ready = visit('/start/clothes', { items: [top, { ...bottom, layer: { status: 'waiting' } }], waitSeconds: 130 })
  expect(ready).toContain('Show me an outfit')
  expect(ready).toContain('about 2 minutes')
})

it('keeps first visit rules for unknown origins', () => {
  const page = visit('/start/clothes?from=other')
  expect(page).toContain('Show me an outfit')
  expect(page).toContain('Add a top and bottom, or a dress.')
  expect(page).not.toContain('aria-label="Close"')
})

it('marks a saved visit and tolerates blocked storage', () => {
  const setItem = vi.fn()
  vi.stubGlobal('localStorage', { setItem })
  markStarted()
  expect(setItem).toHaveBeenCalledWith('swish-started', '1')
  setItem.mockImplementation(() => { throw new Error('Blocked') })
  expect(markStarted).not.toThrow()
})
