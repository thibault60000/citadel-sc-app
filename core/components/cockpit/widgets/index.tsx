import { useRef } from 'react'
import type { Placed, When } from '../../../lib/board'
import type { TelemetryView } from '../../../lib/telemetry'
import { WIDGETS } from './catalog'
import { useBox } from './fit'
import type { Family, Room, WCtx, WidgetDef, WidgetId } from './types'

export { WIDGETS } from './catalog'
export type { WCtx, WidgetId } from './types'

export const FAMILIES: [Family, string][] = [
  ['flight', 'Flight'],
  ['ship', 'Ship'],
  ['ground', 'Ground vehicle'],
  ['person', 'Character'],
  ['session', 'Session'],
]

export const widget = (id: WidgetId) => WIDGETS.find((w) => w.id === id)!
export const isWidget = (id: string): id is WidgetId => WIDGETS.some((w) => w.id === id)

// Some themes give each widget one of five colours.
export const tintOf = (id: WidgetId) => WIDGETS.findIndex((w) => w.id === id) % 5

export const whenOf = (it: Pick<Placed, 'id' | 'when'>): When => {
  if (it.when) return it.when
  if (!isWidget(it.id)) return 'always'
  const def = widget(it.id)
  if (def.ground) return 'ground'
  return def.ship ? 'ship' : 'always'
}

// With no game connected, everything shows.
export function shownNow(when: When, v: TelemetryView): boolean {
  if (when === 'always' || (!v.ship && !v.player)) return true
  if (when === 'ground') return v.aboard && v.ground
  if (when === 'ship') return v.aboard && !v.ground
  return !v.aboard
}

// Widget ids from older versions.
const RENAMED: Record<string, WidgetId> = { ship: 'hull', status: 'lights', location: 'zone' }
export const knownOrOld = (id: string) => isWidget(id) || id in RENAMED
export const renamed = <T extends Placed>(it: T): T => (it.id in RENAMED ? { ...it, id: RENAMED[it.id] } : it)

// Height of a widget's title bar, in pixels.
export const HEAD = 26

// Smallest size in cells of `cw` × `ch` pixels.
export function minCells(id: string, cw: number, ch: number, gap: number): { w: number; h: number } {
  const def = isWidget(id) ? widget(id) : null
  if (!def) return { w: 1, h: 1 }
  return { w: Math.max(1, Math.ceil((def.min[0] + gap) / cw - 1e-6)), h: Math.max(1, Math.ceil((def.min[1] + gap) / ch - 1e-6)) }
}

function tierOf([sw, sh]: WidgetDef['start'], w: number, h: number): Room['tier'] {
  if (w >= sw * 1.5 && h >= sh * 1.25) return 'l'
  return w < sw * 0.75 || h < sh * 0.75 ? 's' : 'm'
}

function roomOf(def: WidgetDef, w: number, h: number): Room {
  return { w, h, wide: w > h * 1.5, tall: h > w * 1.5, tier: tierOf(def.start, w, h) }
}

export function WidgetBody({ it, c }: { it: Placed; c: WCtx }) {
  const ref = useRef<HTMLDivElement>(null)
  const box = useBox(ref)
  const def = isWidget(it.id) ? widget(it.id) : null
  return (
    <div ref={ref} className={`wd wd--${it.id}`}>
      {def && box.w > 0 && <def.Draw c={c} it={it} room={roomOf(def, box.w, box.h)} />}
    </div>
  )
}
