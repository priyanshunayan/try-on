import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const fetchMock = vi.fn<typeof fetch>()
const noContent = () => new Response(null, { status: 204 })
const unauthorized = () => Response.json({ error: 'Try again.' }, { status: 401 })

beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal('fetch', fetchMock.mockReset())
})

afterEach(() => { vi.unstubAllGlobals() })

it('shares the first session and a single renewal even for a late 401', async () => {
  const api = await import('./api.ts')
  const late = Promise.withResolvers<Response>()
  fetchMock.mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(unauthorized()).mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce(noContent()).mockResolvedValueOnce(noContent()).mockResolvedValueOnce(noContent())
  const a = api.deleteItem('a')
  const b = api.deleteItem('b')
  await a
  late.resolve(unauthorized())
  await b
  expect(fetchMock.mock.calls.map(([path, init]) => [path, init?.method])).toEqual([
    ['/api/session', 'POST'], ['/api/items/a', 'DELETE'], ['/api/items/b', 'DELETE'],
    ['/api/session', 'POST'], ['/api/items/a', 'DELETE'], ['/api/items/b', 'DELETE'],
  ])
})

it('retries only once and preserves the request body', async () => {
  const api = await import('./api.ts')
  fetchMock.mockResolvedValueOnce(noContent()).mockResolvedValueOnce(unauthorized())
    .mockResolvedValueOnce(noContent()).mockResolvedValueOnce(unauthorized())
  await expect(api.updateItem('a/b', { inWash: true })).rejects.toMatchObject({
    name: 'ApiProblem', status: 401, message: 'Try again.',
  })
  expect(fetchMock).toHaveBeenCalledTimes(4)
  expect(fetchMock.mock.calls[3]).toEqual(fetchMock.mock.calls[1])
  expect(fetchMock.mock.calls[3]?.[0]).toBe('/api/items/a%2Fb')
})

it('recovers from offline session creation and passes through plain API errors', async () => {
  const api = await import('./api.ts')
  fetchMock.mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(noContent())
    .mockResolvedValueOnce(Response.json({ error: 'Try a smaller photo.', code: 'too_large' }, { status: 413 }))
  await expect(api.getState()).rejects.toMatchObject({
    name: 'ApiProblem', message: "You're offline. Try again when you're connected.",
  })
  await expect(api.uploadPhoto(new File([], 'test'))).rejects.toMatchObject({
    code: 'too_large', status: 413, message: 'Try a smaller photo.',
  })
})

it('keeps the original file and list when decoding fails', async () => {
  const api = await import('./api.ts')
  fetchMock.mockResolvedValueOnce(noContent()).mockResolvedValueOnce(Response.json({ id: '1' }))
  const file = new File([], 'test.heic')
  await api.addItem(file, 'checking')
  const body = fetchMock.mock.calls[1]?.[1]?.body as FormData
  expect(body.get('list')).toBe('checking')
  expect(body.get('photo')).toBe(file)
})
