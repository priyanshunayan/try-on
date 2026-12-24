import { useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { easeOut, ms, reduced } from './motion.ts'

export function useTray(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ id: number; start: number; offset: number } | null>(null)
  const [dy, setDy] = useState(0)

  useLayoutEffect(() => {
    const dialog = ref.current!
    if (!open) return
    const previous = document.activeElement
    dialog.showModal()
    const rise = reduced() ? undefined : dialog.animate(
      [{ transform: 'translateY(100%)' }, { transform: 'none' }],
      { duration: ms.screen, easing: easeOut },
    )
    function resetDrag() {
      rise?.cancel()
      drag.current = null
      setDy(0)
    }
    document.addEventListener('visibilitychange', resetDrag)
    return () => {
      document.removeEventListener('visibilitychange', resetDrag)
      resetDrag()
      dialog.close()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [open])

  function reset() {
    drag.current = null
    setDy(0)
  }

  const handle = {
    onPointerDown(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return
      const dialog = ref.current!
      const offset = new DOMMatrix(getComputedStyle(dialog).transform).m42
      dialog.getAnimations().forEach(animation => animation.cancel())
      drag.current = { id: e.pointerId, start: e.clientY, offset }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e: PointerEvent) {
      if (drag.current?.id === e.pointerId) setDy(Math.max(0, e.clientY - drag.current.start + drag.current.offset))
    },
    onPointerUp(e: PointerEvent) {
      if (drag.current?.id !== e.pointerId) return
      if (e.clientY - drag.current.start > Math.min(90, ref.current!.offsetHeight / 3)) onClose()
      reset()
    },
    onLostPointerCapture: reset,
    onPointerCancel: reset,
  }
  return { ref, handle, dy }
}
