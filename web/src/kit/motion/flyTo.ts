import { easeOut, easeSweep, ms, reduced } from './motion.ts'

const flights = new WeakMap<HTMLElement, () => void>()

// Only the copy moves. The caller can update the real item immediately.
export function flyTo(element: HTMLElement, target: HTMLElement) {
  flights.get(target)?.()
  if (reduced() || !element.isConnected || !target.isConnected) return () => {}
  const from = element.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  const dx = to.x + to.width / 2 - from.x - from.width / 2
  const dy = to.y + to.height / 2 - from.y - from.height / 2
  const copy = element.cloneNode(true) as HTMLElement
  copy.removeAttribute('id')
  copy.inert = true
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, {
    position: 'fixed', top: from.y + 'px', left: from.x + 'px', margin: '0',
    width: from.width + 'px', height: from.height + 'px', objectFit: 'contain',
    pointerEvents: 'none', zIndex: '100', opacity: '0',
  })
  document.body.append(copy)
  const flight = copy.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx}px, ${dy}px) scale(.1)`, opacity: .6 },
  ], { duration: ms.screen, easing: easeSweep })

  function clear() {
    flight.onfinish = flight.oncancel = null
    flight.cancel()
    copy.remove()
    observer.disconnect()
    document.removeEventListener('visibilitychange', clear)
    if (flights.get(target) === clear) flights.delete(target)
  }
  const observer = new MutationObserver(() => {
    if (!element.isConnected || !target.isConnected) clear()
  })
  observer.observe(document.body, { childList: true, subtree: true })
  document.addEventListener('visibilitychange', clear)
  flights.set(target, clear)
  flight.oncancel = clear
  flight.onfinish = () => {
    clear()
    const marker = target.matches('.sw-marker') ? target : target.querySelector('.sw-marker')
    if (!marker || reduced()) return
    marker.animate([
      { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
      { clipPath: 'inset(0)', opacity: 1 },
    ], { duration: ms.change, easing: easeOut })
  }
  return clear
}
