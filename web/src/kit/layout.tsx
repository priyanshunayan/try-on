import { useId } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import { useTray } from './motion/tray.ts'
import { TabMarker, useTabSlide } from './motion/tabs.tsx'

const tabs = [
  { href: '/today', label: 'Today' },
  { href: '/closet', label: 'Closet' },
  { href: '/buy', label: 'Should I buy this?' },
]

type ShellProps = { children: ReactNode; nav?: boolean; className?: string }

function Brand() {
  return <div className="kit-brand" hidden>
    <a href="/">
      <svg aria-hidden="true" viewBox="0 0 100 100" fill="currentColor">
        {[0, 60, 120, 180, 240, 300].map(angle => (
          <ellipse key={angle} cx="50" cy="25" rx="15" ry="24" transform={`rotate(${angle} 50 50)`} />
        ))}
        <circle cx="50" cy="50" r="13" fill="var(--red)" />
      </svg>
      Swish
    </a>
  </div>
}

export function Shell({ children, nav = true, className = '' }: ShellProps) {
  const [path] = useLocation()
  const active = tabs.findIndex(({ href }) => path === href || path.startsWith(href + '/'))
  const screen = useTabSlide(path, active)
  return <div className={`kit-shell ${nav ? 'kit-with-nav' : ''} ${className}`}>
    {!nav && path.startsWith('/start/') && <Brand />}
    {nav && <nav aria-label="Main" className="kit-nav">
      <Brand />
      {tabs.map(({ href, label }, index) => <Link key={href} href={href}
        className={href === '/buy' ? 'kit-buy' : undefined} aria-current={active === index ? 'page' : undefined}>
        {label}<TabMarker active={active === index} />
      </Link>)}
    </nav>}
    {nav ? <div ref={screen} className="kit-screen">{children}</div> : children}
  </div>
}

type TrayProps = { title: string; open: boolean; onClose: () => void; children: ReactNode }

function trapTab(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return
  const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
    'button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]',
  )
  const targets = Array.from(focusable).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
  const start = targets[0]
  const end = targets.at(-1)
  if (document.activeElement === (event.shiftKey ? start : end)) {
    event.preventDefault()
    const target = event.shiftKey ? end : start
    target?.focus()
  }
}

export function Tray({ title, open, onClose, children }: TrayProps) {
  const heading = useId()
  const { ref, handle, dy } = useTray(open, onClose)

  return <dialog className="kit-tray" ref={ref} aria-labelledby={heading}
    data-dragging={dy > 0 || undefined} style={{ transform: dy ? `translateY(${dy}px)` : undefined }}
    onKeyDown={trapTab}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="kit-sheet">
      <header {...handle}>
        <h2 id={heading}>{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
            <path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      {children}
    </div>
  </dialog>
}
