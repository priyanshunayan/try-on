// Milliseconds. Keep the CSS tokens in sync (checked in motion.test.ts).
export const ms = { tap: 150, move: 420, change: 450, screen: 700, wipe: 1100, signature: 1500, hang: 60, hop: 120 }
export const easeOut = 'cubic-bezier(.2,.8,.2,1)'
// For the brush: starts gently, so the eye can follow it across.
export const easeSweep = 'cubic-bezier(.45,0,.25,1)'
export const easeSettle = 'linear(0, .28 12%, .72 28%, .95 44%, 1.045 60%, 1.02 78%, 1)'

export function reduced() {
  return document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function stagger(kind: 'hang' | 'hop', index: number, still = false) {
  if (still || index < 0 || (kind === 'hang' && index >= 8)) return 0
  const delay = kind === 'hop' ? ms.change + index * ms.hop : index * ms.hang
  return Math.min(delay, ms.signature - ms.change)
}

export function settleTime(remaining: number, velocity: number, still = false) {
  if (still || !remaining) return 0
  if (!velocity) return ms.move
  return Math.round(Math.max(ms.tap, Math.min(ms.move, Math.abs(remaining / velocity))))
}

export function swipeIndex(index: number, count: number, dx: number, width: number, velocity: number) {
  const flick = Math.abs(velocity) >= .5 && Math.abs(dx) >= 8
  const step = flick ? -Math.sign(velocity) : Math.abs(dx) >= width * .25 ? -Math.sign(dx) : 0
  return Math.max(0, Math.min(count - 1, index + step))
}

export function dragOffset(index: number, count: number, dx: number, width: number) {
  const end = (index === 0 && dx > 0) || (index === count - 1 && dx < 0)
  return end ? dx / (3 + 6 * Math.abs(dx) / width) : Math.sign(dx) * Math.min(Math.abs(dx), width)
}
