import type { State } from '../../../shared/types.ts'

export function duration(seconds: number) {
  if (seconds < 10) return 'a few seconds'
  if (seconds <= 50) return `about ${Math.ceil(seconds / 10) * 10} seconds`
  const minutes = Math.max(1, Math.round(seconds / 60))
  return minutes === 1 ? 'about a minute' : `about ${minutes} minutes`
}

/** How long until clothes can be tried on, and whether Swish has to stay open for it. */
export function Wait({ state, sending }: { state: State | null; sending?: boolean }) {
  const clothes = state?.items.filter(i => i.list === 'closet') ?? []
  const waiting = state?.photo?.status === 'working' || state?.photo?.status === 'waiting' ||
    clothes.some(i => [i.reading, i.layer.status].some(s => s === 'waiting' || s === 'working'))
  if (sending) return <p role="status">Keep Swish open until your photos finish uploading.</p>
  if (!state || !waiting) return null
  if (!state.aiAvailable) return <p role="status">We’ve reached today’s limit.<br />You can close Swish. We’ll finish tomorrow.</p>
  return <p role="status">Ready in {duration(state.waitSeconds)}.<br />
    You can close Swish. We’ll keep going.</p>
}
