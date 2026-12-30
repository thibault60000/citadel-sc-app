// A grid that never scrolls: the lowest ranked items are left out and counted in the last cell.
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

// The box's unscaled size, since previews are scaled down.
export function useBox(ref: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }))
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return box
}

export interface FitItem {
  key: string
  node: ReactNode
  // Lower ranks are kept first.
  rank?: number
}

function layout(n: number, w: number, h: number, mw: number, mh: number, gap: number) {
  const cols = Math.max(1, Math.floor((w + gap) / (mw + gap)))
  const rows = Math.max(1, Math.floor((h + gap) / (mh + gap)))
  const cap = cols * rows
  const shown = n > cap ? cap : n
  let best = { cols: Math.min(cols, Math.max(1, shown)), rows: Math.ceil(shown / Math.max(1, Math.min(cols, shown))), score: Infinity }
  for (let c = 1; c <= Math.min(cols, shown); c++) {
    const r = Math.ceil(shown / c)
    if (r > rows) continue
    const cw = (w - (c - 1) * gap) / c
    const ch = (h - (r - 1) * gap) / r
    // Prefers the wanted cell shape, then the fewest empty cells.
    const score = Math.abs(Math.log(cw / ch / (mw / mh))) + (c * r - shown) * 0.08
    if (score < best.score) best = { cols: c, rows: r, score }
  }
  return { cols: best.cols, rows: best.rows, cap }
}

export function Fit({ items, cell, gap = 6, className = '' }: { items: FitItem[]; cell: [number, number]; gap?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const box = useBox(ref)
  const { cols, rows, cap } = layout(items.length, box.w, box.h, cell[0], cell[1], gap)
  let shown = items
  let more = 0
  if (items.length > cap) {
    const keep = cap === 1 ? 1 : cap - 1
    const chosen = new Set(
      items
        .map((x, i) => ({ i, rank: x.rank ?? 0 }))
        .sort((a, b) => b.rank - a.rank || a.i - b.i)
        .slice(0, keep)
        .map((x) => x.i),
    )
    shown = items.filter((_, i) => chosen.has(i))
    more = items.length - shown.length
  }
  return (
    <div
      ref={ref}
      className={`wd-fit ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, gap }}
    >
      {box.w > 0 &&
        shown.map((x) => (
          <div key={x.key} className="wd-cell">
            {x.node}
            {cap === 1 && more > 0 && <b className="wd-badge">+{more}</b>}
          </div>
        ))}
      {box.w > 0 && cap > 1 && more > 0 && (
        <div className="wd-cell wd-more" aria-label={`+${more}`}>
          <b>+{more}</b>
        </div>
      )}
    </div>
  )
}
