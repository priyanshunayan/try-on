import { useLayoutEffect } from 'react'
import { useLocation, useSearch } from 'wouter'
import { ApiProblem, Button } from '../../kit/index.ts'
import './start.css'

export function markStarted() {
  try {
    localStorage.setItem('swish-started', '1')
  } catch {
    // The visitor cookie still works when storage is blocked.
  }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiProblem ? error.message : 'Something went wrong. Try again.'
}

function confirmLeave() {
  return window.confirm('Photos are still uploading. Leave before they finish?')
}

export function useVisit(sending: boolean) {
  const [, navigate] = useLocation()
  const from = new URLSearchParams(useSearch()).get('from')
  const origin = from === 'today' || from === 'closet' ? '/' + from : null
  const query = origin ? '?from=' + from : ''

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useLayoutEffect(() => {
    if (!sending) return
    function unload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    // Intercept Back before the router receives popstate and unmounts the upload queue.
    function back(event: NavigateEvent) {
      if (event.navigationType === 'traverse' && event.destination.sameDocument &&
        event.cancelable && !confirmLeave()) event.preventDefault()
    }
    window.addEventListener('beforeunload', unload)
    window.navigation?.addEventListener('navigate', back)
    return () => {
      window.removeEventListener('beforeunload', unload)
      window.navigation?.removeEventListener('navigate', back)
    }
  }, [sending])

  function go(path: string) {
    if (!sending || confirmLeave()) navigate(path)
  }

  const close = origin && <Button className="start-close" variant="secondary" aria-label="Close"
    onClick={() => go(origin)}>
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </Button>

  return { origin, query, close, go, navigate }
}
