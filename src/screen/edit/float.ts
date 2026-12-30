// A movable panel. Until dragged it sits where `auto` says, then its position is kept under `store`.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Size } from '@core/components/cockpit/scenes'
import { clamp, GAP, readPoint, type Point } from './geometry'

// Height of the panel's head, which must stay reachable.
const HEAD = 48

export function useFloat(store: string, auto: Point, w: number, room: Size) {
  const [pinned, setPinned] = useState<Point | null>(() => readPoint(store))
  const grab = useRef<{ dx: number; dy: number; at: Point } | null>(null)
  const p = pinned ?? auto
  const x = clamp(p.x, GAP, Math.max(GAP, room.w - w - GAP))
  const y = clamp(p.y, GAP, Math.max(GAP, room.h - HEAD - GAP))

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input, select, a')) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    grab.current = { dx: e.clientX - x, dy: e.clientY - y, at: { x, y } }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const g = grab.current
    if (g) setPinned({ x: e.clientX - g.dx, y: e.clientY - g.dy })
  }
  const onPointerUp = () => {
    const g = grab.current
    grab.current = null
    if (!g) return
    // A plain click must not pin the panel.
    if (pinned && Math.hypot(pinned.x - g.at.x, pinned.y - g.at.y) > 2) localStorage.setItem(store, JSON.stringify({ x, y }))
  }
  const reset = () => {
    setPinned(null)
    localStorage.removeItem(store)
  }
  return {
    x,
    y,
    maxHeight: room.h - y - GAP,
    pinned: !!pinned,
    reset,
    head: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  }
}
