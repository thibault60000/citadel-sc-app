import { useRef, useState } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import type { Size } from '@core/components/cockpit/scenes'
import { isWidget, widget } from '@core/components/cockpit/widgets'
import type { Placed } from '@core/lib/board'
import type { T } from '../../ui'
import { useFloat } from './float'
import { clamp, GAP, overlap, useMeasured, type Box, type Point } from './geometry'
import { ItemOptions } from './ItemOptions'

const W = 280

// The first side with room that covers neither the widget nor the bar.
function place(r: DOMRect, h: number, room: Size, bar: Box | null): Point {
  const fy = clamp(r.top, GAP, room.h - h - GAP)
  const fx = clamp(r.left, GAP, room.w - W - GAP)
  const tries: Point[] = [
    { x: r.right + GAP, y: fy },
    { x: r.left - GAP - W, y: fy },
    { x: fx, y: r.bottom + GAP },
    { x: fx, y: r.top - GAP - h },
  ]
  const inside = (p: Point) => p.x >= GAP && p.y >= GAP && p.x + W <= room.w - GAP && p.y + h <= room.h - GAP
  const clear = (p: Point) => !bar || !overlap({ ...p, w: W, h }, bar)
  return tries.find((p) => inside(p) && clear(p)) ?? tries.find(inside) ?? { x: Math.max(GAP, room.w - W - GAP), y: fy }
}

export function ItemCard({
  t,
  it,
  anchor,
  room,
  bar,
  store,
  onSet,
  onRemove,
  onDuplicate,
  onClose,
}: {
  t: T
  it: Placed
  // In window pixels.
  anchor: DOMRect
  room: Size
  bar: Box | null
  // Storage key of its pinned position.
  store: string
  onSet: (p: Partial<Placed>, undo?: boolean) => void
  onRemove: () => void
  onDuplicate: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const h = useMeasured(ref, 'offsetHeight', 320)
  const [folded, setFolded] = useState(false)
  const float = useFloat(store, place(anchor, h, room, bar), W, room)
  // A pinned card lying over the widget turns see-through until hovered.
  const over = float.pinned && overlap({ x: float.x, y: float.y, w: W, h }, { x: anchor.left, y: anchor.top, w: anchor.width, h: anchor.height })
  if (!isWidget(it.id)) return null
  const w = widget(it.id)
  return (
    <div
      ref={ref}
      className={`ed-card${folded ? ' is-folded' : ''}${over ? ' is-over' : ''}`}
      style={{ left: float.x, top: float.y, width: W, maxHeight: float.maxHeight, overflowY: 'auto' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header className="ed-card-head ed-movable" {...float.head} title={t('Drag to move')}>
        <Glyph name="g-grip" size={14} className="ed-head-grip" />
        <Glyph name={w.glyph} size={16} />
        <b>{t(w.name)}</b>
        {float.pinned && (
          <button
            type="button"
            className="ed-tool ed-tool--sm"
            onClick={float.reset}
            title={t('Put back beside the widget')}
            aria-label={t('Put back beside the widget')}
          >
            <Glyph name="g-pin" size={14} />
          </button>
        )}
        <button
          type="button"
          className="ed-tool ed-tool--sm"
          aria-expanded={!folded}
          onClick={() => setFolded(!folded)}
          title={folded ? t('Unfold') : t('Fold')}
          aria-label={folded ? t('Unfold') : t('Fold')}
        >
          <Glyph name={folded ? 'g-unfold' : 'g-fold'} size={14} />
        </button>
        <button type="button" className="ed-tool ed-tool--sm" onClick={onClose} title={t('Close')} aria-label={t('Close')}>
          <Glyph name="g-close" size={14} />
        </button>
      </header>

      <ItemOptions t={t} it={it} onSet={onSet} />
      <div className="ed-row">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onDuplicate} title={t('Ctrl+D')}>
          <Glyph name="g-copy" size={14} /> {t('Duplicate')}
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => onSet({ look: undefined })} disabled={!it.look}>
          {t('Default style')}
        </button>
        <button type="button" className="btn btn--ghost btn--sm ed-danger" onClick={onRemove} title={t('Del')}>
          <Glyph name="g-trash" size={14} /> {t('Remove')}
        </button>
      </div>
    </div>
  )
}
