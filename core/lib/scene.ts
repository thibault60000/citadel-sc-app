// Unlike a board, a scene lets widgets overlap. The last one in the list is drawn on top.
import { cleanGauge, cleanLook, cleanWhen, newKey, overlaps, SKINS, type Placed, type Rect, type Skin } from './board'
import { MAX_TABS } from './scene-tabs'

export { activeTabOf, addTab, MAX_TABS, removeTab, renameTab, selectTab, setTabAuto, tabsOf, withTabScene } from './scene-tabs'
export { MAKER_ACCENTS, makerAccentOf, SCREEN_PRESETS, type ScreenSizePreset } from './screen-presets'

export interface Scene {
  cols: number
  rows: number
  // In pixels, taken from each cell.
  gap: number
  skin: Skin
  // Percentage applied on top of each widget's own size. Defaults to 100.
  scale?: number
  items: Placed[]
}

export const SCENE_LIMITS = { cols: [8, 96], rows: [6, 64], gap: [0, 24], scale: [50, 200] } as const
export const DENSITIES = { large: 24, medium: 48, fine: 72 } as const
export type Density = keyof typeof DENSITIES

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)))

// Keeps the cells square.
export const rowsFor = (cols: number, w: number, h: number) => clamp(w > 0 && h > 0 ? (cols * h) / w : (cols * 9) / 16, SCENE_LIMITS.rows)

export function fitScene<T extends Rect>(r: T, cols: number, rows: number, min: { w: number; h: number } = { w: 1, h: 1 }): T {
  const w = Math.min(cols, Math.max(Math.min(min.w, cols), Math.round(r.w)))
  const h = Math.min(rows, Math.max(Math.min(min.h, rows), Math.round(r.h)))
  const x = Math.min(cols - w, Math.max(0, Math.round(r.x)))
  const y = Math.min(rows - h, Math.max(0, Math.round(r.y)))
  return { ...r, x, y, w, h }
}

export const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const
export type Edge = (typeof EDGES)[number]

// The opposite side stays put.
export function stretch(start: Rect, edge: Edge, dx: number, dy: number, cols: number, rows: number, min = { w: 1, h: 1 }): Rect {
  let { x, y, w, h } = start
  if (edge.includes('e')) w = Math.min(cols - x, Math.max(min.w, start.w + dx))
  if (edge.includes('s')) h = Math.min(rows - y, Math.max(min.h, start.h + dy))
  if (edge.includes('w')) {
    const right = start.x + start.w
    x = Math.min(right - min.w, Math.max(0, start.x + dx))
    w = right - x
  }
  if (edge.includes('n')) {
    const end = start.y + start.h
    y = Math.min(end - min.h, Math.max(0, start.y + dy))
    h = end - y
  }
  return { x, y, w, h }
}

// First free spot in reading order. Null when there is none.
export function freeSpot(items: Rect[], w: number, h: number, cols: number, rows: number): { x: number; y: number } | null {
  if (w > cols || h > rows) return null
  for (let y = 0; y + h <= rows; y++) for (let x = 0; x + w <= cols; x++) if (!items.some((d) => overlaps({ x, y, w, h }, d))) return { x, y }
  return null
}

export const spot = (items: Rect[], w: number, h: number, cols: number, rows: number): { x: number; y: number } =>
  freeSpot(items, Math.min(w, cols), Math.min(h, rows), cols, rows) ?? { x: 0, y: 0 }

export function regridScene(s: Scene, cols: number, rows: number): Scene {
  const c = clamp(cols, SCENE_LIMITS.cols)
  const r = clamp(rows, SCENE_LIMITS.rows)
  const kx = c / s.cols
  const ky = r / s.rows
  const items = s.items.map((it) => {
    const x = Math.round(it.x * kx)
    const y = Math.round(it.y * ky)
    // Scales the far edges too, so neighbours stay neighbours.
    const w = Math.max(1, Math.round((it.x + it.w) * kx) - x)
    const h = Math.max(1, Math.round((it.y + it.h) * ky) - y)
    return fitScene({ ...it, x, y, w, h }, c, r)
  })
  return { ...s, cols: c, rows: r, items }
}

export const toFront = <T extends Placed>(items: T[], key: string) => [...items.filter((x) => x.key !== key), ...items.filter((x) => x.key === key)]
export const toBack = <T extends Placed>(items: T[], key: string) => [...items.filter((x) => x.key === key), ...items.filter((x) => x.key !== key)]

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)

// Anything invalid is dropped. Overlaps are kept, since the player chose them.
export function cleanScene(x: unknown, known: (id: string) => boolean): Scene | null {
  if (!isObj(x) || !Array.isArray(x.items)) return null
  const cols = clamp(num(x.cols) ?? DENSITIES.medium, SCENE_LIMITS.cols)
  const rows = clamp(num(x.rows) ?? rowsFor(cols, 16, 9), SCENE_LIMITS.rows)
  const keys = new Set<string>()
  const items: Placed[] = []
  for (const it of x.items.slice(0, 120)) {
    if (!isObj(it) || typeof it.id !== 'string' || !known(it.id)) continue
    let key = typeof it.key === 'string' && it.key ? it.key.slice(0, 40) : newKey()
    if (keys.has(key)) key = newKey()
    keys.add(key)
    const p: Placed = fitScene({ key, id: it.id, x: num(it.x) ?? 0, y: num(it.y) ?? 0, w: num(it.w) ?? 6, h: num(it.h) ?? 4 }, cols, rows)
    const look = cleanLook(it.look)
    if (look) p.look = look
    const gauge = cleanGauge(it.gauge)
    if (gauge) p.gauge = gauge
    const when = cleanWhen(it.when)
    if (when) p.when = when
    if (typeof it.text === 'string') p.text = it.text.slice(0, 400)
    items.push(p)
  }
  return {
    cols,
    rows,
    gap: clamp(num(x.gap) ?? 6, SCENE_LIMITS.gap),
    skin: SKINS.includes(x.skin as Skin) ? (x.skin as Skin) : 'glass',
    ...(num(x.scale) !== undefined && num(x.scale) !== 100 ? { scale: clamp(num(x.scale)!, SCENE_LIMITS.scale) } : {}),
    items,
  }
}

export type ScreenKind = 'overlay' | 'display'
export type Ground = 'none' | 'solid' | 'gradient'

export interface ScreenLook {
  ground: Ground
  // Also the colour of the veil.
  color: string
  // The gradient's other end.
  color2: string
  // Percentage of `color` laid over the game.
  veil: number
  // Percentage applied on top of each widget's own.
  opacity: number
  // Percentage of the screen's smaller side.
  margin: number
  borderless?: boolean
  // Percentage.
  textScale?: number
  // Percentage.
  numScale?: number
  makerAccent?: boolean
  hideTitles?: boolean
  hideButtons?: boolean
  reduceFx?: boolean
}

export const TAB_AUTOS = ['ship', 'ground', 'foot'] as const
export type TabAuto = (typeof TAB_AUTOS)[number]

export interface ScreenTab {
  id: string
  name: string
  scene: Scene
  // Selects the tab when the player enters a ship, a ground vehicle, or leaves them.
  auto?: TabAuto
}

export interface Screen {
  id: string
  kind: ScreenKind
  // The system's name for the monitor. Null for the main one, or for a plain window.
  monitor: string | null
  // In CSS pixels. Kept so the screen can be drawn while unplugged.
  w: number
  h: number
  shown: boolean
  // For a panel mounted upside down.
  flip?: boolean
  look: ScreenLook
  scene: Scene
  // `scene` always mirrors the active tab.
  tabs?: ScreenTab[]
  activeTab?: string
}

export const OVERLAY_ID = 'overlay'
export const MAX_DISPLAYS = 4
export const LOOK_LIMITS = { veil: [0, 80], opacity: [0, 100], margin: [0, 10], textScale: [85, 160], numScale: [60, 130] } as const
const SIZE_LIMITS = [320, 7680] as const

export const lookFor = (kind: ScreenKind): ScreenLook => ({
  ground: kind === 'overlay' ? 'none' : 'solid',
  color: kind === 'overlay' ? '#000000' : '#05070a',
  color2: '#0b1a26',
  veil: 0,
  opacity: 100,
  margin: 0,
})

export const marginOf = (s: Pick<Screen, 'w' | 'h' | 'look'>) => Math.max(0, Math.round((Math.min(s.w, s.h) * s.look.margin) / 100))
export function innerOf(s: Pick<Screen, 'w' | 'h' | 'look'>): { w: number; h: number } {
  const m = marginOf(s)
  return { w: Math.max(1, s.w - 2 * m), h: Math.max(1, s.h - 2 * m) }
}

const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '')
const id = (x: unknown) => (typeof x === 'string' && /^[a-z0-9]{1,24}$/.test(x) ? x : null)
const hex = (x: unknown, fallback: string) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : fallback)

export function cleanScreenLook(x: unknown, kind: ScreenKind): ScreenLook {
  const d = lookFor(kind)
  if (!isObj(x)) return d
  const grounds: Ground[] = ['none', 'solid', 'gradient']
  return {
    ground: grounds.includes(x.ground as Ground) ? (x.ground as Ground) : d.ground,
    color: hex(x.color, d.color),
    color2: hex(x.color2, d.color2),
    veil: clamp(num(x.veil) ?? d.veil, LOOK_LIMITS.veil),
    opacity: clamp(num(x.opacity) ?? d.opacity, LOOK_LIMITS.opacity),
    margin: clamp(num(x.margin) ?? d.margin, LOOK_LIMITS.margin),
    ...(x.borderless === true ? { borderless: true } : {}),
    ...(num(x.textScale) !== undefined && num(x.textScale) !== 100 ? { textScale: clamp(num(x.textScale)!, LOOK_LIMITS.textScale) } : {}),
    ...(num(x.numScale) !== undefined && num(x.numScale) !== 100 ? { numScale: clamp(num(x.numScale)!, LOOK_LIMITS.numScale) } : {}),
    ...(x.makerAccent === true ? { makerAccent: true } : {}),
    ...(x.hideTitles === true ? { hideTitles: true } : {}),
    ...(x.hideButtons === true ? { hideButtons: true } : {}),
    ...(x.reduceFx === true ? { reduceFx: true } : {}),
  }
}

function cleanTabs(x: unknown, known: (id: string) => boolean): ScreenTab[] {
  const tabs: ScreenTab[] = []
  for (const raw of Array.isArray(x) ? x : []) {
    if (tabs.length >= MAX_TABS) break
    if (!isObj(raw)) continue
    const key = id(raw.id)
    if (!key || tabs.some((t) => t.id === key)) continue
    const scene = cleanScene(raw.scene, known)
    if (!scene) continue
    const auto = TAB_AUTOS.find((a) => a === raw.auto)
    tabs.push({ id: key, name: text(raw.name, 28) || key, scene, ...(auto ? { auto } : {}) })
  }
  return tabs
}

// The overlay always comes first, and no two screens share a monitor.
// `main` is the size of the main monitor, for an overlay that never had one.
export function cleanScreens(
  x: unknown,
  known: (id: string) => boolean,
  starter: (room: { w: number; h: number }) => Scene,
  main: { w: number; h: number },
): Screen[] {
  const list = Array.isArray(x) ? x.filter(isObj) : []
  const used = new Set<string>()
  const one = (d: Record<string, unknown>, kind: ScreenKind, key: string): Screen => {
    const w = clamp(num(d.w) ?? main.w, SIZE_LIMITS)
    const h = clamp(num(d.h) ?? main.h, SIZE_LIMITS)
    const look = cleanScreenLook(d.look, kind)
    let monitor: string | null = text(d.monitor, 120) || null
    if (monitor && used.has(monitor)) monitor = null
    if (monitor) used.add(monitor)
    const baseScene = cleanScene(d.scene, known) ?? starter(innerOf({ w, h, look }))
    const tabs = cleanTabs(d.tabs, known)
    const activeTab = tabs.length ? (tabs.find((t) => t.id === d.activeTab)?.id ?? tabs[0].id) : undefined
    const activeScene = activeTab ? (tabs.find((t) => t.id === activeTab)?.scene ?? baseScene) : baseScene
    return {
      id: key,
      kind,
      monitor,
      w,
      h,
      shown: d.shown === true,
      ...(d.flip === true ? { flip: true } : {}),
      look,
      scene: activeScene,
      ...(tabs.length ? { tabs, activeTab } : {}),
    }
  }
  const o = list.find((d) => d.kind === 'overlay')
  const out = [one(o ?? {}, 'overlay', OVERLAY_ID)]
  for (const d of list) {
    if (out.length > MAX_DISPLAYS) break
    const key = id(d.id)
    if (d.kind !== 'display' || !key || key === OVERLAY_ID || out.some((s) => s.id === key)) continue
    out.push(one(d, 'display', key))
  }
  return out
}

// Settings from before 1.0 kept the overlay and the other screens apart.
export function screensFrom(old: { overlay?: unknown; overlayScene?: unknown; displays?: unknown }): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [{ id: OVERLAY_ID, kind: 'overlay', shown: old.overlay === true, scene: old.overlayScene }]
  if (Array.isArray(old.displays))
    for (const d of old.displays)
      if (isObj(d)) out.push({ id: d.id, kind: 'display', monitor: d.monitor, w: d.w, h: d.h, shown: d.on === true, scene: d.scene })
  return out
}

export interface SavedScene {
  id: string
  name: string
  // Size of the screen it was made on.
  w: number
  h: number
  at: number
  scene: Scene
}

export const MAX_SAVES = 40

export function cleanSaves(x: unknown, known: (id: string) => boolean): SavedScene[] {
  if (!Array.isArray(x)) return []
  const out: SavedScene[] = []
  for (const v of x) {
    if (out.length >= MAX_SAVES) break
    const key = isObj(v) ? id(v.id) : null
    if (!isObj(v) || !key || out.some((o) => o.id === key)) continue
    const scene = cleanScene(v.scene, known)
    if (!scene) continue
    out.push({
      id: key,
      name: text(v.name, 40) || key,
      w: clamp(num(v.w) ?? 1920, SIZE_LIMITS),
      h: clamp(num(v.h) ?? 1080, SIZE_LIMITS),
      at: num(v.at) ?? 0,
      scene,
    })
  }
  return out
}

export const sceneFor = (s: Scene, w: number, h: number): Scene => regridScene(s, s.cols, rowsFor(s.cols, w, h))
