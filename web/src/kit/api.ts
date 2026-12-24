import type { ApiError, BodyPhoto, Item, Occasion, Outfit, State, Suggestion, Verdict } from '../../../shared/types.ts'

export class ApiProblem extends Error {
  readonly status: number
  readonly code?: ApiError['code']

  constructor(message: string, status = 0, code?: ApiError['code']) {
    super(message)
    this.name = 'ApiProblem'
    this.status = status
    this.code = code
  }
}

const offline = "You're offline. Try again when you're connected."
const fallback = 'Something went wrong. Try again.'

async function send(path: string, init?: RequestInit) {
  try {
    return await fetch(path, init)
  } catch {
    throw new ApiProblem(offline)
  }
}

async function check(response: Response) {
  if (response.ok) return response
  const body: ApiError | null = await response.json().catch(() => null)
  throw new ApiProblem(body?.error || fallback, response.status, body?.code)
}

let session: Promise<void> | undefined

export function startSession(): Promise<void> {
  return session ??= send('/api/session', { method: 'POST' }).then(check).then(() => {}).catch(error => {
    session = undefined
    throw error
  })
}

async function request(path: string, init?: RequestInit) {
  const initial = startSession()
  await initial
  let response = await send(path, init)
  if (response.status === 401) {
    // A late 401 from the old session can reuse a renewal that already finished.
    if (session === initial) session = undefined
    await startSession()
    response = await send(path, init)
  }
  return check(response)
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await request(path, init)
  if (response.status === 204) return undefined as T
  try {
    return await response.json()
  } catch (error) {
    throw new ApiProblem(error instanceof SyntaxError ? fallback : offline, response.status)
  }
}

function write(method: 'POST' | 'PATCH', data: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
}

async function shrink(file: File): Promise<File> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const canvas = document.createElement('canvas')
    try {
      const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const context = canvas.getContext('2d')
      if (!context) return file
      context.fillStyle = 'white'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
    } finally {
      image.close()
    }
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    return blob ? new File([blob], 'photo.jpg', { type: blob.type }) : file
  } catch {
    return file
  }
}

async function upload<T>(path: string, photo: File, list?: 'closet' | 'checking') {
  const body = new FormData()
  if (list) body.set('list', list)
  body.set('photo', await shrink(photo))
  return json<T>(path, { method: 'POST', body })
}

export const getState = () => json<State>('/api/state')
export const createLink = () => json<{ url: string }>('/api/link', { method: 'POST' })

// These are document navigations. Only the confirmation form should redeem a link.
export const openLinkUrl = (token: string) => '/open/' + encodeURIComponent(token)
export function submitLink(token: string) {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = openLinkUrl(token)
  document.body.append(form)
  form.submit()
  form.remove()
}

export const uploadPhoto = (photo: File) => upload<BodyPhoto>('/api/photo', photo)
export const addItem = (photo: File, list: 'closet' | 'checking' = 'closet') => upload<Item>('/api/items', photo, list)

type ItemChanges = Partial<Pick<Item, 'name' | 'category' | 'inWash' | 'list'>>
const itemPath = (id: string) => '/api/items/' + encodeURIComponent(id)
export const updateItem = (id: string, changes: ItemChanges) => json<Item>(itemPath(id), write('PATCH', changes))
export const deleteItem = (id: string) => json<void>(itemPath(id), { method: 'DELETE' })
export const retryItem = (id: string) => json<Item>(itemPath(id) + '/retry', { method: 'POST' })
export const getVerdict = (id: string) => json<Verdict>(itemPath(id) + '/verdict')

export function getSuggestions({ occasion, item, count }: { occasion: Occasion; item?: string; count?: number }) {
  const query = new URLSearchParams({ occasion })
  if (item !== undefined) query.set('item', item)
  if (count !== undefined) query.set('count', String(count))
  return json<{ outfits: Suggestion[] }>('/api/suggestions?' + query)
}

type OutfitChanges = Partial<Pick<Outfit, 'saved' | 'wornOn'>>
export const createOutfit = (data: Suggestion & OutfitChanges) => json<Outfit>('/api/outfits', write('POST', data))
export const updateOutfit = (id: string, changes: OutfitChanges) =>
  json<Outfit>('/api/outfits/' + encodeURIComponent(id), write('PATCH', changes))

export async function getFile(name: string): Promise<Blob> {
  const response = await request('/api/files/' + encodeURIComponent(name))
  return response.blob().catch(() => { throw new ApiProblem(offline) })
}
