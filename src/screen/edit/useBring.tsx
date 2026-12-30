import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import { isFree, type Size } from '@core/components/cockpit/scenes'
import { minCells, whenOf, widget, type WidgetId } from '@core/components/cockpit/widgets'
import { newKey, together, type Placed, type Rect } from '@core/lib/board'
import type { Scene } from '@core/lib/scene'
import { clamp, type Point } from './geometry'

interface Bring {
  id: WidgetId
  at: Point
  moved: boolean
  rect: Rect | null
  ok: boolean
}

export function useBring({
  scene,
  size,
  canvas,
  extra,
  onTap,
  onDrop,
}: {
  scene: Scene
  size: Size
  // CSS selector of the drawn scene.
  canvas: string
  extra: (id: WidgetId) => Partial<Placed>
  onTap: (id: WidgetId) => void
  onDrop: (it: Placed) => void
}) {
  const [bring, setBring] = useState<Bring | null>(null)

  // Tries the starting size, then the exact place of a widget it may share with, then the smallest size.
  const landing = (id: WidgetId, p: Point): { rect: Rect | null; ok: boolean } => {
    const box = document.querySelector<HTMLElement>(canvas)?.getBoundingClientRect()
    if (!box || p.x < box.left || p.x > box.right || p.y < box.top || p.y > box.bottom) return { rect: null, ok: false }
    const { cols, rows, gap, items } = scene
    const cw = size.w / cols
    const ch = size.h / rows
    const at = { x: ((p.x - box.left) / box.width) * cols, y: ((p.y - box.top) / box.height) * rows }
    const min = minCells(id, cw, ch, gap)
    const middle = (w: number, h: number): Rect => ({ x: clamp(Math.round(at.x - w / 2), 0, cols - w), y: clamp(Math.round(at.y - h / 2), 0, rows - h), w, h })
    const [startW, startH] = widget(id).start
    const big = middle(Math.min(cols, Math.max(min.w, Math.round((startW + gap) / cw))), Math.min(rows, Math.max(min.h, Math.round((startH + gap) / ch))))
    const when = whenOf({ id, ...extra(id) })
    const under = items.find(
      (o) => !together(whenOf(o), when) && at.x >= o.x && at.x < o.x + o.w && at.y >= o.y && at.y < o.y + o.h && o.w >= min.w && o.h >= min.h,
    )
    const tries = [big, ...(under ? [{ x: under.x, y: under.y, w: under.w, h: under.h }] : []), middle(Math.min(cols, min.w), Math.min(rows, min.h))]
    const rect = tries.find((r) => isFree(items, r, when))
    return { rect: rect ?? big, ok: !!rect }
  }

  const grab = (id: WidgetId, e: ReactPointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const start = { x: e.clientX, y: e.clientY }
    let cur: Bring = { id, at: start, moved: false, rect: null, ok: false }
    setBring(cur)
    const move = (ev: PointerEvent) => {
      const at = { x: ev.clientX, y: ev.clientY }
      const moved = cur.moved || Math.hypot(at.x - start.x, at.y - start.y) > 8
      cur = { ...cur, at, moved, ...(moved ? landing(id, at) : { rect: null, ok: false }) }
      setBring(cur)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
      setBring(null)
    }
    const up = () => {
      end()
      if (!cur.moved) return onTap(id)
      if (cur.rect && cur.ok) onDrop({ key: newKey(), id, ...cur.rect, ...extra(id) })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
  }

  const carried = bring?.moved ? (
    <span className={`ed-carry${bring.rect ? (bring.ok ? ' is-ok' : ' is-bad') : ''}`} style={{ left: bring.at.x, top: bring.at.y }}>
      <Glyph name={widget(bring.id).glyph} size={20} />
    </span>
  ) : null

  return { grab, carried, incoming: bring?.rect ? { rect: bring.rect, ok: bring.ok } : null }
}
