import { useState, type CSSProperties, type KeyboardEvent as RKey, type PointerEvent as RPointer } from 'react'
import type { Placed, Rect } from '../../lib/board'
import { fitScene, stretch, EDGES, type Edge, type Scene } from '../../lib/scene'
import { Glyph } from './glyphs'
import { isWidget, minCells, whenOf, widget, type WCtx } from './widgets'
import { Item } from './Item'
import { inView, isFree, rivals, sharing, type Size, type View } from './scenes'

interface Drag {
  key: string
  mode: 'move' | Edge
  start: Rect
  px: number
  py: number
  // Pointer travel, in screen pixels.
  dx: number
  dy: number
  target: Rect
  free: boolean
  moved: boolean
}

export function SceneCanvas({
  c,
  scene,
  size,
  scale = 1,
  edit,
  grid,
  view = 'all',
  sel,
  onSel,
  onChange,
  onRemove,
  incoming = null,
}: {
  c: WCtx
  scene: Scene
  // The screen, in CSS pixels.
  size: Size
  // The preview is scaled down, so pointer distances must be scaled back up.
  scale?: number
  edit: boolean
  grid: boolean
  view?: View
  sel: string | null
  onSel: (key: string | null) => void
  onChange: (items: Placed[]) => void
  onRemove: (key: string) => void
  incoming?: { rect: Rect; ok: boolean } | null
}) {
  const { t } = c
  const [drag, setDrag] = useState<Drag | null>(null)
  const { cols, rows, gap } = scene
  const cw = size.w / cols
  const ch = size.h / rows
  const half = gap / 2
  const shown = edit ? scene.items.filter((it) => inView(it, view)) : scene.items
  // Without a game, widgets sharing a place would overlap. The ship's one wins.
  const idle = !edit && !c.v.ship && !c.v.player

  const boxOf = (r: Rect, dx = 0, dy = 0): CSSProperties => ({
    width: Math.max(4, r.w * cw - gap),
    height: Math.max(4, r.h * ch - gap),
    transform: `translate(${r.x * cw + half + dx}px, ${r.y * ch + half + dy}px)`,
  })

  const down = (e: RPointer, it: Placed, mode: string) => {
    if (!edit || e.button !== 0) return
    if (mode === 'move' && (e.target as HTMLElement).closest('button, input, select, textarea, a')) return
    e.preventDefault()
    e.stopPropagation()
    const node = e.currentTarget as HTMLElement
    node.setPointerCapture(e.pointerId)
    // Focused so the keyboard acts on it.
    node.closest<HTMLElement>('.bd-item')?.focus({ preventScroll: true })
    const start = { x: it.x, y: it.y, w: it.w, h: it.h }
    setDrag({ key: it.key, mode: mode as Drag['mode'], start, px: e.clientX, py: e.clientY, dx: 0, dy: 0, target: start, free: true, moved: false })
  }
  const move = (e: RPointer) => {
    if (!drag) return
    const dx = (e.clientX - drag.px) / scale
    const dy = (e.clientY - drag.py) / scale
    const cx = Math.round(dx / cw)
    const cy = Math.round(dy / ch)
    const st = drag.start
    const it = scene.items.find((x) => x.key === drag.key)
    if (!it) return
    const target =
      drag.mode === 'move'
        ? fitScene({ ...st, x: st.x + cx, y: st.y + cy }, cols, rows)
        : stretch(st, drag.mode, cx, cy, cols, rows, minCells(it.id, cw, ch, gap))
    setDrag({ ...drag, dx, dy, target, free: isFree(scene.items, target, whenOf(it), drag.key), moved: drag.moved || Math.abs(dx) + Math.abs(dy) > 3 })
  }
  // A second click selects the widget underneath.
  const beneath = (key: string, e: RPointer) => {
    const it = shown.find((x) => x.key === key)
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / scale / cw
    const y = (e.clientY - box.top) / scale / ch
    return it && sharing(shown, it).find((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)?.key
  }
  const up = (e: RPointer) => {
    if (!drag) return
    if (drag.moved && drag.free) onChange(scene.items.map((x) => (x.key === drag.key ? { ...x, ...drag.target } : x)))
    else onSel(drag.key === sel ? (beneath(drag.key, e) ?? drag.key) : drag.key)
    setDrag(null)
  }

  // Arrows move the focused widget. With Shift, they resize it.
  const key = (e: RKey, it: Placed) => {
    if (!edit) return
    const k = e.key
    if (k === 'Delete' || k === 'Backspace') return (e.preventDefault(), onRemove(it.key))
    if (k === 'Enter' || k === ' ') return (e.preventDefault(), onSel(it.key))
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]
    if (!d) return
    e.preventDefault()
    const r = e.shiftKey
      ? stretch(it, d[0] ? 'e' : 's', d[0], d[1], cols, rows, minCells(it.id, cw, ch, gap))
      : fitScene({ ...it, x: it.x + d[0], y: it.y + d[1] }, cols, rows)
    if (isFree(scene.items, r, whenOf(it), it.key)) onChange(scene.items.map((x) => (x.key === it.key ? { ...x, ...r } : x)))
  }

  const style: CSSProperties = {
    width: size.w,
    height: size.h,
    '--cw': `${cw}px`,
    '--ch': `${ch}px`,
    '--gap': `${gap}px`,
    // Keeps the grid lines one pixel wide at any scale.
    '--line-w': `${Math.max(1, 1 / scale)}px`,
  }

  return (
    <div
      className={`scn bd-grid bd-grid--${scene.skin}${edit ? ' is-edit' : ''}${edit && grid ? ' scn--grid' : ''}${drag ? ' is-dragging' : ''}`}
      style={style}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      onPointerDown={(e) => edit && e.target === e.currentTarget && onSel(null)}
    >
      {edit && !scene.items.length && (
        <div className="scn-empty">
          <Glyph name="g-hud" size={28} />
          <p>{t('Your screen is empty: add instruments, then drag them wherever you like.')}</p>
        </div>
      )}
      {drag?.moved &&
        rivals(scene.items, whenOf(scene.items.find((x) => x.key === drag.key)!), drag.key)
          .filter((x) => !inView(x, view) && isWidget(x.id))
          .map((x) => (
            <span key={x.key} className="scn-other" style={boxOf(x)}>
              <Glyph name={widget(x.id as Parameters<typeof widget>[0]).glyph} size={20} />
            </span>
          ))}
      {drag?.moved && <div className={`bd-ghost scn-ghost${drag.free ? '' : ' is-bad'}`} style={boxOf(drag.target)} />}
      {incoming && <div className={`bd-ghost scn-ghost${incoming.ok ? '' : ' is-bad'}`} style={boxOf(incoming.rect)} />}
      {drag?.moved && (
        <span className="scn-coords" style={{ transform: `translate(${drag.target.x * cw + half}px, ${Math.max(0, drag.target.y * ch - 22)}px)` }}>
          {drag.target.x + 1}, {drag.target.y + 1} · {drag.target.w} × {drag.target.h}
        </span>
      )}
      {shown.map((it, i) => {
        const dragged = drag?.key === it.key
        const pair = sharing(shown, it)
        let st: CSSProperties = boxOf(it)
        if (dragged && drag.moved) st = drag.mode === 'move' ? boxOf(it, drag.dx, drag.dy) : boxOf(drag.target)
        return (
          <Item
            key={it.key}
            it={dragged && drag.mode !== 'move' && drag.moved ? { ...it, ...drag.target } : it}
            c={c}
            edit={edit}
            on={sel === it.key}
            dragged={dragged && drag.moved}
            hidden={idle && (whenOf(it) === 'foot' || whenOf(it) === 'ground') && pair.length > 0}
            className={edit && pair.length ? `is-sharing is-sharing--${whenOf(it)}` : ''}
            style={{
              ...st,
              zIndex: dragged ? 500 : sel === it.key ? 498 : i + 1 + (pair.length ? (whenOf(it) === 'foot' ? 200 : whenOf(it) === 'ground' ? 100 : 0) : 0),
              '--i': i,
            }}
            handles={EDGES}
            onDown={(e, mode) => down(e, it, mode)}
            onKey={(e) => key(e, it)}
          />
        )
      })}
    </div>
  )
}
