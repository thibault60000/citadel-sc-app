// `Size` is the room left inside the screen's margin.
import { newKey, overlaps, together, type Placed, type Rect, type When } from '../../lib/board'
import { cleanSaves, DENSITIES, freeSpot, regridScene, rowsFor, type SavedScene, type Scene, type ScreenTab } from '../../lib/scene'
import { LAYOUTS, PANEL_STRIP, STRIP, type Layout, type Template } from './layouts'
import { knownOrOld, minCells, renamed, whenOf, widget, type WidgetId } from './widgets'

export type { Template } from './layouts'

export interface Size {
  w: number
  h: number
}

const GLASS = new Set<Template>(['hud', 'cockpit', 'panel', 'controls'])
const ratioOf = (screen: Size) => screen.w / Math.max(1, screen.h)
const isStrip = (screen: Size) => ratioOf(screen) >= 2.6

function laid(list: Layout, rows: number, skin: Scene['skin'], screen: Size, cols: number): Scene {
  const base: Scene = {
    cols: 48,
    rows,
    gap: 6,
    skin,
    items: list.map(([id, x, y, w, h, when, text]) => ({ key: newKey(), id, x, y, w, h, ...(when ? { when } : {}), ...(text ? { text } : {}) })),
  }
  return settle(regridScene(base, cols, rowsFor(cols, screen.w, screen.h)), screen)
}

export function templateFor(name: Template, screen: Size, cols: number = DENSITIES.medium): Scene {
  if ((name === 'hud' || name === 'cockpit') && isStrip(screen)) {
    return ratioOf(screen) >= 4 ? laid(PANEL_STRIP, 10, 'hud', screen, cols) : laid(STRIP, 14, 'hud', screen, cols)
  }
  return laid(LAYOUTS[name], 27, GLASS.has(name) ? 'glass' : 'hud', screen, cols)
}

export function defaultTabsFor(screen: Size, cols: number = DENSITIES.medium, _overlay = false): ScreenTab[] {
  return [
    { id: 'ship', name: 'Ship', auto: 'ship', scene: templateFor(isStrip(screen) ? 'cockpit' : 'ship', screen, cols) },
    { id: 'foot', name: 'On foot', auto: 'foot', scene: templateFor('foot', screen, cols) },
    { id: 'ground', name: 'Ground', auto: 'ground', scene: templateFor('ground', screen, cols) },
    { id: 'map', name: 'Map', scene: templateFor('map', screen, cols) },
    { id: 'salvage', name: 'Salvage', scene: templateFor('salvage', screen, cols) },
    { id: 'mining', name: 'Mining', scene: templateFor('mining', screen, cols) },
    { id: 'social', name: 'Social', scene: templateFor('social', screen, cols) },
    { id: 'stats', name: 'Stats', scene: templateFor('stats', screen, cols) },
  ]
}

export const starterFor = (screen: Size, cols: number = DENSITIES.medium) => templateFor('ship', screen, cols)

export const emptyScene = (screen: Size, cols: number = DENSITIES.medium): Scene => ({
  cols,
  rows: rowsFor(cols, screen.w, screen.h),
  gap: 6,
  skin: 'glass',
  items: [],
})

export const VIEWS = ['all', 'ship', 'ground', 'foot'] as const
export type View = (typeof VIEWS)[number]
export const inView = (it: Placed, view: View) => view === 'all' || together(whenOf(it), view)

// Widgets that can be visible at the same time as one shown `when`.
export const rivals = (items: Placed[], when: When, key?: string) => items.filter((x) => x.key !== key && together(when, whenOf(x)))
export const isFree = (items: Placed[], r: Rect, when: When, key?: string) => !rivals(items, when, key).some((x) => overlaps(r, x))
// Widgets in the same place, shown at other moments.
export const sharing = (items: Placed[], it: Placed) => items.filter((x) => x.key !== it.key && overlaps(x, it) && !together(whenOf(x), whenOf(it)))

// Shrinks the widget if needed. Null when the screen is full.
export function addTo(scene: Scene, id: WidgetId, screen: Size, extra: Partial<Placed> = {}): Placed | null {
  const def = widget(id)
  const cw = screen.w / scene.cols
  const ch = screen.h / scene.rows
  const min = minCells(id, cw, ch, scene.gap)
  const w = Math.min(scene.cols, Math.max(min.w, Math.round((def.start[0] + scene.gap) / cw)))
  const h = Math.min(scene.rows, Math.max(min.h, Math.round((def.start[1] + scene.gap) / ch)))
  const others = rivals(scene.items, whenOf({ id, ...extra }))
  for (const [ww, hh] of [
    [w, h],
    [min.w, min.h],
  ]) {
    const at = freeSpot(others, ww, hh, scene.cols, scene.rows)
    if (at) return { key: newKey(), id, w: ww, h: hh, ...at, ...extra }
  }
  return null
}

export const extraOf = (id: WidgetId, view: View = 'all'): Partial<Placed> => ({
  ...(id === 'value' ? { gauge: { metric: 'speed', as: 'number' } } : {}),
  ...(view === 'all' ? {} : { when: view }),
})

export function copyOf(scene: Scene, it: Placed, screen: Size): Placed | null {
  const at = freeSpot(rivals(scene.items, whenOf(it)), it.w, it.h, scene.cols, scene.rows)
  if (at) return { ...it, key: newKey(), ...at }
  const spot = addTo(scene, it.id as WidgetId, screen, { when: it.when })
  return spot && { ...it, ...spot }
}

// The new setting may make it cover a neighbour. It then moves or shrinks. Null when nothing fits.
export function withItem(scene: Scene, key: string, patch: Partial<Placed>, screen: Size): Placed[] | null {
  const it = scene.items.find((x) => x.key === key)
  if (!it) return scene.items
  let next: Placed = { ...it, ...patch }
  const when = whenOf(next)
  if (!isFree(scene.items, next, when, key)) {
    const rest = { ...scene, items: rivals(scene.items, when, key) }
    const at = freeSpot(rest.items, next.w, next.h, scene.cols, scene.rows)
    const spot = at ? { w: next.w, h: next.h, ...at } : addTo(rest, next.id as WidgetId, screen, { when })
    if (!spot) return null
    next = { ...next, x: spot.x, y: spot.y, w: spot.w, h: spot.h }
  }
  return scene.items.map((x) => (x.key === key ? next : x))
}

// Enforces minimum sizes and overlaps. Widgets that no longer fit are dropped.
export function settle(scene: Scene, room: Size): Scene {
  const cw = room.w / scene.cols
  const ch = room.h / scene.rows
  const kept: Placed[] = []
  let changed = false
  for (const it of scene.items) {
    const min = minCells(it.id, cw, ch, scene.gap)
    let r: Placed = it
    if (it.w < min.w || it.h < min.h) {
      const w = Math.min(scene.cols, Math.max(it.w, min.w))
      const h = Math.min(scene.rows, Math.max(it.h, min.h))
      r = { ...it, w, h, x: Math.min(it.x, scene.cols - w), y: Math.min(it.y, scene.rows - h) }
    }
    if (!isFree(kept, r, whenOf(r))) {
      const others = rivals(kept, whenOf(r))
      const big = freeSpot(others, r.w, r.h, scene.cols, scene.rows)
      const small = big ? null : freeSpot(others, min.w, min.h, scene.cols, scene.rows)
      if (big) r = { ...r, ...big }
      else if (small) r = { ...r, ...small, w: min.w, h: min.h }
      else {
        changed = true
        continue
      }
    }
    if (r !== it) changed = true
    kept.push(r)
  }
  return changed ? { ...scene, items: kept } : scene
}

export const savesOf = (saves: unknown): SavedScene[] =>
  cleanSaves(saves, knownOrOld).map((x) => ({ ...x, scene: { ...x.scene, items: x.scene.items.map(renamed) } }))

export const shortId = () => Math.random().toString(36).slice(2, 10)
