import type { ReactNode } from 'react'
import { BrushStroke } from './BrushStroke.tsx'
import { stagger } from './motion.ts'

type Content = { children: ReactNode }

export function Stamp({ children }: Content) {
  return <div className="sw-stamp"><BrushStroke />{children}</div>
}

export function SwingAway({ children, similar }: Content & { similar: ReactNode }) {
  return <div className="sw-away"><div>{children}</div><div>{similar}</div></div>
}

export function HopIn({ index, children }: Content & { index: number }) {
  return <div className="sw-hop" style={{ animationDelay: stagger('hop', index) + 'ms' }}>{children}</div>
}

export function HangIn({ index, children }: Content & { index: number }) {
  if (index >= 8) return <>{children}</>
  return <div className="sw-hang" style={{ animationDelay: stagger('hang', index) + 'ms' }}>{children}</div>
}

export function HeartDab({ saved }: { saved: boolean }) {
  const heart = 'M12 21C10 19 2 14 2 8A5.35 5.35 0 0 1 12 5A5.35 5.35 0 0 1 22 8C22 14 14 19 12 21Z'
  return <svg className="sw-heart" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path d={heart} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    {saved && <>
      <path className="sw-fill" d={heart} fill="currentColor" />
      <circle cx="12" cy="12" r="12" stroke="currentColor" fill="none" opacity="0" />
    </>}
  </svg>
}
