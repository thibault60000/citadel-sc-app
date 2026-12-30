// No setPointerCapture here: it misbehaves across several monitors.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { ScreenTab } from '@core/lib/scene'

const SKIP_SEL = 'canvas, input, textarea, select, [data-noswipe], .scn-top, .tab-live, .dsp-hold, .ed-bar, .ed-tabs-wrap, .ed-sheet'

interface SwipeState {
  dragX: number
  hint: { side: 'left' | 'right'; name: string } | null
  slideDir: 'next' | 'prev' | null
  onPointerDown: (e: ReactPointerEvent) => void
}

export function useSwipeTabs({
  enabled,
  tabs,
  activeId,
  onSwitch,
}: {
  enabled: boolean
  tabs: ScreenTab[]
  activeId: string
  onSwitch: (tabId: string) => void
}): SwipeState {
  const [dragX, setDragX] = useState(0)
  const [hint, setHint] = useState<SwipeState['hint']>(null)
  const [slideDir, setSlideDir] = useState<'next' | 'prev' | null>(null)
  const suppressClickUntil = useRef(0)
  const latest = useRef({ tabs, activeId, onSwitch })
  latest.current = { tabs, activeId, onSwitch }

  // Swallows the click that follows a completed swipe.
  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil.current) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('click', onClickCapture, true)
    return () => window.removeEventListener('click', onClickCapture, true)
  }, [])

  const onPointerDown = (e: ReactPointerEvent) => {
    if (!enabled || tabs.length < 2) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest(SKIP_SEL)) return

    const startX = e.clientX
    const startY = e.clientY
    const startedAt = performance.now()
    const pid = e.pointerId
    let locked: 'h' | 'v' | null = null

    const adjacent = (dir: 'next' | 'prev') => {
      const { tabs: list, activeId: cur } = latest.current
      const idx = Math.max(
        0,
        list.findIndex((t) => t.id === cur),
      )
      return list[(idx + (dir === 'next' ? 1 : -1) + list.length) % list.length]
    }

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return
      if (ev.pointerType === 'mouse' && ev.buttons === 0) {
        cleanup()
        return
      }
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!locked) {
        if (Math.hypot(dx, dy) < 14) return
        locked = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'h' : 'v'
      }
      if (locked !== 'h') return
      const visual = Math.sign(dx) * Math.min(72, Math.abs(dx) * 0.34)
      setDragX(visual)
      if (Math.abs(dx) >= 24) {
        const dir = dx < 0 ? 'next' : 'prev'
        const dest = adjacent(dir)
        if (dest) setHint({ side: dx < 0 ? 'right' : 'left', name: dest.name })
      } else {
        setHint(null)
      }
    }

    const finish = (ev: PointerEvent, cancelled: boolean) => {
      if (ev.pointerId !== pid) return
      const dx = ev.clientX - startX
      const dt = performance.now() - startedAt
      const wasH = locked === 'h'
      cleanup()
      if (!wasH) return
      suppressClickUntil.current = performance.now() + 250
      if (cancelled) return
      const fastFlick = dt < 280 && Math.abs(dx) >= 28
      if (Math.abs(dx) >= 56 || fastFlick) {
        const dir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev'
        const dest = adjacent(dir)
        if (dest) {
          setSlideDir(dir)
          setTimeout(() => setSlideDir((cur) => (cur === dir ? null : cur)), 260)
          latest.current.onSwitch(dest.id)
        }
      }
    }

    const onUp = (ev: PointerEvent) => finish(ev, false)
    const onCancel = (ev: PointerEvent) => finish(ev, true)
    const onBlur = () => cleanup()

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('blur', onBlur)
      setDragX(0)
      setHint(null)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('blur', onBlur)
  }

  return { dragX, hint, slideDir, onPointerDown }
}
