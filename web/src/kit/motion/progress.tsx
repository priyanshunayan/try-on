import type { ComponentProps, ReactNode } from 'react'
import { StrokeWipe } from './BrushStroke.tsx'

// React detaches callback refs on unmount. Removing the animation when
// hidden also gives a complete, still drawing if the page is suspended.
function watch(element: Element | null) {
  if (!element || !window.IntersectionObserver) return
  let visible = false
  function update() {
    element?.toggleAttribute('data-playing', visible && !document.hidden)
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting
    update()
  })
  observer.observe(element)
  document.addEventListener('visibilitychange', update)
  return () => {
    observer.disconnect()
    document.removeEventListener('visibilitychange', update)
  }
}

export function Hanger() {
  return <svg ref={watch} aria-hidden="true" viewBox="0 0 64 40" className="sw-hanger"
    stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none">
    <path d="M25 9C25 0 39 0 39 8C39 15 32 12 32 19L5 32Q1 36 7 36H57Q63 36 59 32L32 19" />
  </svg>
}

/** A picture of clothes. While we work on it, a band of steam passes down it as if it's being pressed. */
export function Photo({ busy, ...props }: Omit<ComponentProps<'img'>, 'ref' | 'className'> & { busy?: boolean }) {
  return <img {...props} ref={busy ? watch : undefined} className={busy ? 'sw-steam' : undefined} />
}

export function WriteIn({ children }: { children: string }) {
  return <span className="sw-writing" key={children}>{children}</span>
}

const contour = `M80 49Q75 45 74 39C65 40 65 27 70 28
  Q64 18 73 16C70 6 84 3 89 8Q102 5 104 16L102 24L107 32L103 33
  Q103 44 93 44L94 52Q108 57 115 69L130 94L120 101
  Q126 124 142 139Q150 145 145 151L138 149Q115 133 107 114L103 132
  Q116 154 121 184L151 245L141 249Q145 259 162 262Q171 267 160 269
  L132 269L128 255L116 260Q92 210 83 175Q68 221 40 248L32 244
  Q29 254 42 263Q52 272 35 269L13 255L23 238L14 232Q40 197 51 154
  L62 128L59 104L44 133L34 164Q30 175 24 164L26 153Q28 131 42 100
  L34 95L51 66Q54 60 74 53L75 43Q86 56 94 52Q83 69 74 53`

export function SketchFigure({ children }: { children?: ReactNode }) {
  const figure = <svg ref={children ? undefined : watch} className="sw-figure" viewBox="0 0 176 280" aria-hidden="true">
    <g className="sw-colour">
      <path d={contour} fill="var(--cream)" />
      <path fill="var(--blue)" d="M62 128Q78 134 103 132Q116 154 121 184L151 245L116 260Q92 210 83 175Q68 221 40 248L14 232Q40 197 51 154Z" />
      <path fill="var(--ink)" d="M74 39L70 28Q64 18 73 16C70 6 84 3 89 8Q102 5 104 16Q85 15 83 28L79 26Z" />
      <path fill="none" stroke="var(--ink)" strokeWidth="2" d="M42 100L60 106M120 101L110 106M59 104L63 82M107 114L101 86M62 128Q78 133 103 132M27 241L37 229M128 255L146 247" />
    </g>
    <path className="sw-line" pathLength="1" d={contour} fill="none" stroke="currentColor"
      strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
  return children ? <StrokeWipe cover={figure}>{children}</StrokeWipe> : figure
}

type RailProps = { items: readonly ReactNode[]; matches?: ReactNode }

export function Rail({ items, matches }: RailProps) {
  const ready = matches !== undefined
  const clothes = items.length ? Array.from({ length: 6 }, (_, i) => items[i % items.length]) : []
  return <div className="sw-rail" ref={watch}>
    {ready ? <div className="sw-stop">{matches}</div> :
      <div className="sw-track" inert aria-hidden="true">
        {[...clothes, ...clothes].map((item, i) => <div key={i}>{item}</div>)}
      </div>}
  </div>
}
