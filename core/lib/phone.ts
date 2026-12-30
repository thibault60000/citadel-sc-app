// Upright and sideways are two layouts. The one the player never touched follows the other.
import { SKINS, together, type Placed, type Skin } from './board'
import type { TelemetryView } from './telemetry-view'
import { cleanScene, fitScene, freeSpot, SCENE_LIMITS, type Scene } from './scene'

export const PHONE_KINDS = ['flight', 'combat', 'work', 'foot', 'group', 'blank'] as const
export type PhoneKind = (typeof PHONE_KINDS)[number]
export type Turn = 'tall' | 'wide'

export interface PhonePage {
  id: string
  kind: PhoneKind
  name?: string
  tall?: Scene
  wide?: Scene
}

export interface PhoneLayout {
  pages: PhonePage[]
  awake: boolean
  follow: boolean
  // Overrides each page's own look.
  skin?: Skin
}

export const MAX_PAGES = 8

export const defaultLayout = (): PhoneLayout => ({
  pages: (['flight', 'combat', 'work', 'foot', 'group'] as const).map((kind) => ({ id: kind, kind })),
  awake: true,
  follow: true,
})

interface Room {
  w: number
  h: number
}

export const turnOf = (r: Room): Turn => (r.w > r.h ? 'wide' : 'tall')

// Assumed size of an ordinary phone, until the device has been held that way.
const TALL: Room = { w: 378, h: 595 }
const BAR = 64
export function sideRoom(other: Room | null, turn: Turn): Room {
  const o = other ?? (turn === 'tall' ? { w: TALL.h, h: TALL.w } : TALL)
  return { w: Math.max(200, turn === 'tall' ? o.h : o.h - BAR), h: Math.max(160, turn === 'tall' ? o.w - BAR : o.w - 20) }
}

// 32 px, about the width of a fingertip.
const CELL = 32
const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(n)))
export const phoneGrid = (r: Room) => ({ cols: clamp(r.w / CELL, SCENE_LIMITS.cols), rows: clamp(r.h / CELL, SCENE_LIMITS.rows) })

// Widgets keep their reading order and shrink together until they fit. The ones that still do not are left out.
export function turned(s: Scene, cols: number, rows: number, min: (it: Placed) => { w: number; h: number }): Scene {
  const order = [...s.items].sort((a, b) => a.y - b.y || a.x - b.x)
  let best: Placed[] = []
  for (let k = 1; k > 0.3; k -= 0.1) {
    const out: Placed[] = []
    for (const it of order) {
      const m = min(it)
      const size = fitScene({ x: 0, y: 0, w: it.w * k, h: it.h * k }, cols, rows, m)
      const others = out.filter((o) => together(o.when ?? 'always', it.when ?? 'always'))
      const at = freeSpot(others, size.w, size.h, cols, rows)
      if (at) out.push({ ...it, w: size.w, h: size.h, ...at })
    }
    if (out.length > best.length) best = out
    if (best.length === order.length) break
  }
  return { ...s, cols, rows, items: best }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

// Anything invalid is dropped.
export function cleanLayout(x: unknown, known: (id: string) => boolean): PhoneLayout {
  if (!isObj(x) || !Array.isArray(x.pages)) return defaultLayout()
  const pages: PhonePage[] = []
  for (const p of x.pages) {
    if (pages.length >= MAX_PAGES) break
    if (!isObj(p) || typeof p.id !== 'string' || !/^[a-z0-9]{1,24}$/.test(p.id) || pages.some((o) => o.id === p.id)) continue
    const name = typeof p.name === 'string' ? p.name.trim().slice(0, 24) : ''
    const tall = cleanScene(p.tall, known)
    const wide = cleanScene(p.wide, known)
    pages.push({
      id: p.id,
      kind: PHONE_KINDS.includes(p.kind as PhoneKind) ? (p.kind as PhoneKind) : 'blank',
      ...(name ? { name } : {}),
      ...(tall ? { tall } : {}),
      ...(wide ? { wide } : {}),
    })
  }
  const skin = SKINS.find((k) => k === x.skin)
  return {
    pages: pages.length ? pages : defaultLayout().pages,
    awake: x.awake !== false,
    follow: pages.length ? x.follow === true : true,
    ...(skin ? { skin } : {}),
  }
}

// Layouts saved before `follow` existed keep it off.
const MODE_PAGE: Record<string, PhoneKind> = { combat: 'combat', turret: 'combat', missile: 'combat', mining: 'work', salvage: 'work', scanning: 'work' }

// Null while the game says nothing.
export function pageFor(v: Pick<TelemetryView, 'aboard' | 'player'>): PhoneKind | null {
  if (!v.player) return null
  return v.aboard ? (MODE_PAGE[v.player.mode ?? ''] ?? 'flight') : 'foot'
}

export function movePage(pages: PhonePage[], id: string, by: -1 | 1): PhonePage[] {
  const i = pages.findIndex((p) => p.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= pages.length) return pages
  const out = [...pages]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}
