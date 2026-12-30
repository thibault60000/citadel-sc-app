export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Look {
  title?: boolean
  accent?: Accent
  // Background opacity, from 0 to 100.
  fill?: number
  frame?: boolean
  // Percentage, from 50 to 200.
  zoom?: number
  label?: string
  // Takes precedence over `accent`.
  color?: string
  bg?: string
  ink?: string
  spin?: boolean
  buttons?: boolean
  compact?: boolean
  fx?: boolean
}

const HEX = /^#[0-9a-f]{6}$/i
const isHex = (x: unknown): x is string => typeof x === 'string' && HEX.test(x)

export const ACCENTS = ['auto', 'cyan', 'amber', 'green', 'red', 'violet', 'ink'] as const
export type Accent = (typeof ACCENTS)[number]

export interface Gauge {
  metric: string
  as: 'number' | 'bar' | 'ring' | 'spark'
  // Above these when `high`, below them otherwise.
  warn?: number | null
  alert?: number | null
  high?: boolean
}

export const WHENS = ['always', 'ship', 'ground', 'foot'] as const
export type When = (typeof WHENS)[number]
// A ship widget and an on-foot one never show together, so they may share a place.
export const together = (a: When, b: When) => a === 'always' || b === 'always' || a === b
export const cleanWhen = (x: unknown): When | undefined => (WHENS.includes(x as When) ? (x as When) : undefined)

export interface Placed extends Rect {
  // The same widget can be there twice, so its id is not enough.
  key: string
  id: string
  look?: Look
  // Defaults to the widget's own.
  when?: When
  gauge?: Gauge
  text?: string
}

export const CONTEXTS = ['foot', 'ship', 'ground', 'combat', 'quantum'] as const
export type Context = (typeof CONTEXTS)[number]

export interface Board {
  id: string
  name: string
  cols: number
  // In pixels.
  row: number
  // In pixels.
  gap: number
  // Widgets slide up into the free room above them.
  compact: boolean
  skin: Skin
  when: Context | null
  items: Placed[]
}

export const SKINS = ['hud', 'plain', 'glass', 'bare', 'warbird', 'phosphor', 'brass', 'neon', 'arcade', 'blueprint'] as const
export type Skin = (typeof SKINS)[number]

export const LIMITS = { cols: [4, 24], row: [16, 120], gap: [0, 24], zoom: [50, 200], fill: [0, 100] } as const
const MAX_ROWS = 200

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)))

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export function fit<T extends Rect>(r: T, cols: number, min: { w: number; h: number } = { w: 1, h: 1 }): T {
  const w = Math.min(cols, Math.max(Math.min(min.w, cols), Math.round(r.w)))
  const h = Math.min(MAX_ROWS, Math.max(min.h, Math.round(r.h)))
  const x = Math.min(cols - w, Math.max(0, Math.round(r.x)))
  const y = Math.min(MAX_ROWS - h, Math.max(0, Math.round(r.y)))
  return { ...r, x, y, w, h }
}

// `moved` stays where it was dropped and pushes the others down.
export function settle<T extends Placed>(items: T[], moved: T | null, compact: boolean): T[] {
  let list = items.map((x) => ({ ...x }))
  if (moved) {
    list = list.filter((x) => x.key !== moved.key)
    list.push({ ...moved })
  }
  // The moved one comes first on its row, so the others give way.
  const order = [...list].sort((a, b) => a.y - b.y || (moved && a.key === moved.key ? -1 : moved && b.key === moved.key ? 1 : a.x - b.x))
  const done: T[] = []
  if (moved) done.push(order.find((x) => x.key === moved.key)!)
  for (const it of order) {
    if (moved && it.key === moved.key) continue
    let y = it.y
    while (done.some((d) => overlaps({ ...it, y }, d))) y++
    done.push({ ...it, y: Math.min(y, MAX_ROWS - it.h) })
  }
  const out = compact ? squeeze(done) : done
  // Keeps the list order, so React keys and focus stay put.
  return sortLike(out, items)
}

function sortLike<T extends Placed>(out: T[], like: T[]): T[] {
  const at = new Map(like.map((x, i) => [x.key, i]))
  return [...out].sort((a, b) => (at.get(a.key) ?? 1e9) - (at.get(b.key) ?? 1e9))
}

export function squeeze<T extends Placed>(items: T[]): T[] {
  const order = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const done: T[] = []
  for (const it of order) {
    let y = it.y
    while (y > 0 && !done.some((d) => overlaps({ ...it, y: y - 1 }, d))) y--
    done.push({ ...it, y })
  }
  return done
}

// First free spot, in reading order.
export function room(items: Rect[], w: number, h: number, cols: number): { x: number; y: number } {
  const ww = Math.min(w, cols)
  for (let y = 0; y < MAX_ROWS; y++) for (let x = 0; x + ww <= cols; x++) if (!items.some((d) => overlaps({ x, y, w: ww, h }, d))) return { x, y }
  return { x: 0, y: bottom(items) }
}

export const bottom = (items: Rect[]) => items.reduce((m, r) => Math.max(m, r.y + r.h), 0)

export function regrid<T extends Placed>(items: T[], from: number, to: number, compact: boolean): T[] {
  if (from === to) return items
  const k = to / from
  const scaled = items.map((it) => fit({ ...it, x: Math.round(it.x * k), w: Math.max(1, Math.round(it.w * k)) }, to))
  return settle(scaled, null, compact)
}

let seq = 0
export const newKey = (prefix = 'w') => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const str = (x: unknown, max = 60) => (typeof x === 'string' ? x.slice(0, max) : undefined)
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)

export function cleanLook(x: unknown): Look | undefined {
  if (!isObj(x)) return undefined
  const l: Look = {}
  if (typeof x.title === 'boolean') l.title = x.title
  if (typeof x.frame === 'boolean') l.frame = x.frame
  if (typeof x.spin === 'boolean') l.spin = x.spin
  if (typeof x.buttons === 'boolean') l.buttons = x.buttons
  if (typeof x.compact === 'boolean') l.compact = x.compact
  if (typeof x.fx === 'boolean') l.fx = x.fx
  if (ACCENTS.includes(x.accent as Accent)) l.accent = x.accent as Accent
  if (num(x.fill) !== undefined) l.fill = clamp(num(x.fill)!, LIMITS.fill)
  if (num(x.zoom) !== undefined) l.zoom = clamp(num(x.zoom)!, LIMITS.zoom)
  if (str(x.label, 40)) l.label = str(x.label, 40)
  for (const k of ['color', 'bg', 'ink'] as const) if (isHex(x[k])) l[k] = (x[k] as string).toLowerCase()
  return Object.keys(l).length ? l : undefined
}

export function cleanGauge(x: unknown): Gauge | undefined {
  if (!isObj(x) || !str(x.metric)) return undefined
  const as = (['number', 'bar', 'ring', 'spark'] as const).find((a) => a === x.as) ?? 'number'
  const g: Gauge = { metric: str(x.metric)!, as }
  if (num(x.warn) !== undefined) g.warn = num(x.warn)
  if (num(x.alert) !== undefined) g.alert = num(x.alert)
  if (typeof x.high === 'boolean') g.high = x.high
  return g
}

// For stored or pasted boards. Anything invalid is dropped.
export function cleanBoard(x: unknown, known: (id: string) => boolean, id?: string): Board | null {
  if (!isObj(x) || !Array.isArray(x.items)) return null
  const cols = clamp(num(x.cols) ?? 12, LIMITS.cols)
  const keys = new Set<string>()
  const items: Placed[] = []
  for (const it of x.items.slice(0, 80)) {
    if (!isObj(it) || !str(it.id) || !known(it.id as string)) continue
    let key = str(it.key, 40) || newKey()
    if (keys.has(key)) key = newKey()
    keys.add(key)
    const p: Placed = fit({ key, id: it.id as string, x: num(it.x) ?? 0, y: num(it.y) ?? 0, w: num(it.w) ?? 3, h: num(it.h) ?? 4 }, cols)
    const look = cleanLook(it.look)
    if (look) p.look = look
    const gauge = cleanGauge(it.gauge)
    if (gauge) p.gauge = gauge
    const when = cleanWhen(it.when)
    if (when) p.when = when
    if (str(it.text, 400) !== undefined) p.text = str(it.text, 400)
    items.push(p)
  }
  const compact = x.compact === true
  return {
    id: id ?? (str(x.id, 40) || newKey('b')),
    name: str(x.name, 40)?.trim() || 'Board',
    cols,
    row: clamp(num(x.row) ?? 40, LIMITS.row),
    gap: clamp(num(x.gap) ?? 10, LIMITS.gap),
    compact,
    skin: SKINS.includes(x.skin as Skin) ? (x.skin as Skin) : 'hud',
    when: CONTEXTS.includes(x.when as Context) ? (x.when as Context) : null,
    items: settle(items, null, compact),
  }
}

const PREFIX = 'CIT1:'

// One line to paste in a chat. It holds the layout only, nothing about the player.
export function boardCode(b: Board): string {
  const { id: _id, ...rest } = b
  const json = JSON.stringify(rest)
  const bytes = new TextEncoder().encode(json)
  let bin = ''
  for (const c of bytes) bin += String.fromCharCode(c)
  return PREFIX + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Accepts a code or raw JSON.
export function readBoardCode(code: string, known: (id: string) => boolean): Board | null {
  const s = code.trim()
  try {
    let json: unknown
    if (s.startsWith('{')) json = JSON.parse(s)
    else {
      const body = s.startsWith(PREFIX) ? s.slice(PREFIX.length) : s
      if (!/^[A-Za-z0-9_-]+$/.test(body) || body.length > 60000) return null
      const b64 = body.replace(/-/g, '+').replace(/_/g, '/')
      const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
      json = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))
    }
    return cleanBoard(json, known, newKey('b'))
  } catch {
    return null
  }
}
