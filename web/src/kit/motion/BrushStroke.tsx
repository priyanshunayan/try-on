import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { easeSweep, ms, reduced } from './motion.ts'
import './motion.css'

type BrushProps = { mode?: 'paint' | 'wipe' | 'flick' | 'half' | 'still'; className?: string }

// Long dry bristle tracks cut into the loaded centre. Keep the texture static
// so only the enclosing clip has to move, even on a full-width sweep.
const tracks = Array.from({ length: 42 }, (_, i) => {
  const x = i * 53 % 121
  const y = 33 + (i * 17 % 41) * .83
  const length = 34 + (i * 71 % 245)
  return <path key={i} d={`M${x} ${y} q${length * .45} ${-length * .075} ${length} ${-length * .095}`}
    strokeWidth={.3 + (i % 4) * .18} opacity={i % 5 ? .22 : .7} />
})

export function BrushStroke({ mode = 'paint', className = '' }: BrushProps) {
  const id = useId()
  return <svg aria-hidden="true" viewBox="0 0 440 76" preserveAspectRatio="none"
    className={`sw-brush sw-${mode} ${className}`}>
    <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="440" height="76">
      <path fill="white" d="M4 59l18-14-8 3 29-12-15 3Q99 19 213 12L171 13Q325 0 419 9l-17 2 27 2-9 3 15 1-6 3 9 2-13 5 5 1-17 4 11 1Q300 42 190 45l31 1Q87 54 13 72l9-6-17 3 12-9-14 3Z" />
      <path fill="none" stroke="white" strokeWidth="1.2" d="M1 55Q89 17 272 8M9 49Q82 25 169 17M4 72Q160 40 352 39M35 70Q152 48 254 46M265 7Q367 2 432 10M63 29Q157 12 268 11"/>
      <g fill="none" stroke="black">{tracks}</g>
      <path d="M0 60Q76 33 147 30Q84 34 0 65M0 48Q52 33 107 29Q43 36 0 52M440 27L331 31 440 29M440 17L392 16 440 15"/>
    </mask>
    <path mask={`url(#${id})`} fill="currentColor" d="M0 51Q113 6 293 2L440 1V42Q142 49 0 76Z" />
  </svg>
}

type WipeProps = { children: ReactNode; first?: boolean; replay?: string | number; cover?: ReactNode }

export function StrokeWipe({ children, first, replay, cover }: WipeProps) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = ref.current!
    if (reduced()) return
    const curtain = root.querySelector(':scope > .sw-sweep > .sw-curtain')!
    const brush = root.querySelector(':scope > .sw-sweep > svg')!
    const animations: Animation[] = []
    const observer = new MutationObserver(play)
    function play() {
      if (root.querySelector('.kit-stage[aria-busy="true"]')) return
      observer.disconnect()
      if (reduced()) return cancel()
      const timing = { duration: first ? ms.signature : ms.wipe, easing: easeSweep }
      animations.push(curtain.animate([
        { clipPath: 'polygon(0 -2%,100% -14%,100% 100%,0 100%)', opacity: 1 },
        { clipPath: 'polygon(0 114%,100% 102%,100% 100%,0 100%)', opacity: 1 },
      ], timing), brush.animate([
        { transform: 'translateY(-31%) rotate(-4deg)', opacity: 1 },
        { transform: 'translateY(415%) rotate(-4deg)', opacity: 1 },
      ], timing))
      animations[0]!.onfinish = animations[0]!.oncancel = cancel
    }
    // A cold Stage can finish decoding after the first layout. Leave the
    // previous outfit in place while waiting and never hide the new one.
    root.dataset.wiping = ''
    observer.observe(root, { attributes: true, attributeFilter: ['aria-busy'], subtree: true })
    function cancel() {
      observer.disconnect()
      delete root.dataset.wiping
      for (const animation of animations) {
        animation.onfinish = animation.oncancel = null
        animation.cancel()
      }
      document.removeEventListener('visibilitychange', cancel)
    }
    document.addEventListener('visibilitychange', cancel)
    play()
    return cancel
  }, [first, replay])
  return <div className="sw-reveal" ref={ref}>
    {children}
    <div className="sw-sweep" aria-hidden="true">
      <div className="sw-curtain">{cover}</div>
      <BrushStroke mode="still" />
    </div>
  </div>
}
