import { useId, useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Link, useLocation } from 'wouter'

type ShellProps = { children: ReactNode; nav?: boolean; className?: string }

export function Shell({ children, nav = true, className = '' }: ShellProps) {
  const [path] = useLocation()
  return <div className={`kit-shell ${nav ? 'kit-with-nav' : ''} ${className}`}>
    {children}
    {nav && <nav aria-label="Main" className="kit-nav">
      <Link href="/today" aria-current={path === '/today' ? 'page' : undefined}>Today</Link>
      <Link href="/closet" aria-current={path.startsWith('/closet') ? 'page' : undefined}>Closet</Link>
      <Link href="/buy" className="kit-buy" aria-current={path === '/buy' ? 'page' : undefined}>Should I buy this?</Link>
    </nav>}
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
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    if (!open) return
    const previous = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [open])

  return <dialog className="kit-tray" ref={ref} aria-labelledby={heading}
    onKeyDown={trapTab}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="kit-sheet">
      <header>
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
