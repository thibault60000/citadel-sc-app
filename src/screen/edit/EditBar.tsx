import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import type { Size, View } from '@core/components/cockpit/scenes'
import type { T } from '../../ui'
import { clamp, GAP, readPoint, type Point } from './geometry'
import type { useHistory } from './useHistory'
import { ViewPick } from './ViewPick'

export type Sheet = 'add' | 'screen' | 'saves'

export const BAR = { w: 1020, h: 52 }

export function useBarPosition(id: string, room: Size, width: number) {
  const store = `citadelle-edit-bar:${id}`
  // A negative coordinate stands for the default place, centred at the top.
  const [at, setAt] = useState<Point>(() => readPoint(store) ?? { x: -1, y: -1 })
  const w = Math.min(width, room.w - 2 * GAP)
  const x = at.x < 0 ? (room.w - w) / 2 : clamp(at.x, GAP, Math.max(GAP, room.w - w - GAP))
  const y = at.y < 0 ? 16 : clamp(at.y, GAP, Math.max(GAP, room.h - BAR.h - GAP))
  const move = (to: Point) => {
    setAt(to)
    localStorage.setItem(store, JSON.stringify(to))
  }
  return { x, y, move }
}

export function EditBar({
  t,
  ref,
  bar,
  view,
  onView,
  sheet,
  onSheet,
  history,
  onDone,
  extra,
}: {
  t: T
  ref: RefObject<HTMLDivElement | null>
  bar: ReturnType<typeof useBarPosition>
  view: View
  onView: (view: View) => void
  sheet: Sheet | null
  onSheet: (sheet: Sheet) => void
  history: Pick<ReturnType<typeof useHistory>, 'undo' | 'redo' | 'canUndo' | 'canRedo'>
  onDone: () => void
  extra?: ReactNode
}) {
  const drag = useRef<{ dx: number; dy: number } | null>(null)
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { dx: e.clientX - bar.x, dy: e.clientY - bar.y }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const start = drag.current
    if (start) bar.move({ x: e.clientX - start.dx, y: e.clientY - start.dy })
  }
  const onPointerUp = () => {
    drag.current = null
  }

  const tool = (glyph: GlyphName, name: string, onClick: () => void, disabled: boolean) => (
    <button type="button" className="ed-tool" disabled={disabled} onClick={onClick} title={t(name)} aria-label={t(name)}>
      <Glyph name={glyph} size={18} />
    </button>
  )

  return (
    <div ref={ref} className="ed-bar" role="toolbar" aria-label={t('Edit the screen')} style={{ left: bar.x, top: bar.y }}>
      <span className="ed-grip" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} title={t('Move the bar')}>
        <Glyph name="g-grip" size={18} />
      </span>
      <button type="button" className="ed-tool ed-tool--add" aria-pressed={sheet === 'add'} onClick={() => onSheet('add')}>
        <Glyph name="g-plus" size={18} />
        <span>{t('Add')}</span>
      </button>
      <ViewPick t={t} view={view} onView={onView} />
      <button
        type="button"
        className="ed-tool ed-tool--lbl"
        aria-pressed={sheet === 'screen'}
        onClick={() => onSheet('screen')}
        title={t('Theme, background and grid')}
      >
        <Glyph name="g-hud" size={17} />
        <span>{t('Theme')}</span>
      </button>
      <button
        type="button"
        className="ed-tool ed-tool--lbl"
        aria-pressed={sheet === 'saves'}
        onClick={() => onSheet('saves')}
        title={t('Save or load a layout')}
      >
        <Glyph name="g-layers" size={17} />
        <span>{t('Save / Load')}</span>
      </button>
      <span className="ed-sep" />
      {tool('g-undo', 'Undo (Ctrl+Z)', history.undo, !history.canUndo)}
      {tool('g-redo', 'Redo (Ctrl+Y)', history.redo, !history.canRedo)}
      <span className="ed-sep" />
      {extra}
      <button type="button" className="btn btn--sm ed-done" onClick={onDone} title={t('Esc')}>
        <Glyph name="g-check" size={15} /> {t('Done')}
      </button>
    </div>
  )
}
