// The game never sends an arrival, so it is worked out from the location path and the quantum drive.
// Several rules come from Star Big Title by GrakePch (MIT, github.com/GrakePch/star-big-title).
import { SKINS, type Skin } from './board'
import { PLACE_SERVICES, type DesktopPlace, type DesktopPlaceKind, type PlaceService } from './pack'
import { list, num, obj, str, type TelemetryState } from './telemetry-state'

export interface ArrivalPrefs {
  on: boolean
  // 1 is the designed size.
  size: number
  // Seconds on screen.
  hold: number
  names: boolean
  entry: ArrivalEntry
  color: ArrivalColor
  theme: Skin | 'screen'
  at: ArrivalAt
}

const ARRIVAL_ENTRIES = ['approach', 'cut'] as const
export type ArrivalEntry = (typeof ARRIVAL_ENTRIES)[number]
export const ARRIVAL_COLORS = ['theme', 'white', 'cyan', 'amber', 'green', 'violet'] as const
export type ArrivalColor = (typeof ARRIVAL_COLORS)[number]
export const ARRIVAL_AT = ['top', 'middle', 'bottom'] as const
export type ArrivalAt = (typeof ARRIVAL_AT)[number]

export const ARRIVAL_DEFAULTS: ArrivalPrefs = {
  on: true,
  size: 1,
  hold: 4,
  names: true,
  entry: 'approach',
  color: 'theme',
  theme: 'screen',
  at: 'middle',
}
export const ARRIVAL_RANGE = { size: [0.5, 1.3], hold: [2, 8] } as const

export function arrivalPrefs(raw: unknown): ArrivalPrefs {
  const o = obj(raw) ?? {}
  const within = (k: keyof typeof ARRIVAL_RANGE) => {
    const [min, max] = ARRIVAL_RANGE[k]
    return Math.max(min, Math.min(max, num(o[k]) ?? ARRIVAL_DEFAULTS[k]))
  }
  const flag = (k: 'on' | 'names') => (typeof o[k] === 'boolean' ? (o[k] as boolean) : ARRIVAL_DEFAULTS[k])
  const one = <V extends string>(k: 'entry' | 'color' | 'at', all: readonly V[]) => all.find((v) => v === o[k]) ?? (ARRIVAL_DEFAULTS[k] as V)
  return {
    on: flag('on'),
    size: within('size'),
    hold: within('hold'),
    names: flag('names'),
    entry: one('entry', ARRIVAL_ENTRIES),
    color: one('color', ARRIVAL_COLORS),
    at: one('at', ARRIVAL_AT),
    theme: SKINS.find((x) => x === o.theme) ?? 'screen',
  }
}

export interface Loc {
  id: string
  name: string
}

export interface ArrivalSample {
  // In the universe and alive.
  playing: boolean
  menu: boolean
  traveling: boolean
  target: Loc | null
  // Milliseconds until the drive lets go.
  eta: number | null
  // In m/s.
  speed: number | null
  path: Loc[]
}

const loc = (x: unknown): Loc | null => {
  const o = obj(x)
  const id = str(o?.id)
  return id ? { id, name: (str(o?.display_name) ?? '').replace(/\s+/g, ' ').trim() } : null
}

const LOST = /_ACTOR_(DEAD|RESPAWN|SPAWN)$/

// Events numbered below `since` were already seen.
export function arrivalSample(state: TelemetryState, since: number): ArrivalSample {
  const game = state.sections.game?.value
  const ship = obj(state.sections.vehicle?.value.state)
  const actor = obj(state.sections.actor?.value.state)
  const quantum = obj(ship?.quantum_travel)
  const path = list(obj(actor?.location)?.hierarchy).map(loc)
  const eta = num(quantum?.eta_seconds)
  return {
    playing: (!game || str(game.state) === 'GAME_STATE_IN_GAME') && !!actor && !state.events.some((e) => e.at > since && LOST.test(e.type)),
    menu: game?.menu_open === true,
    traveling: str(quantum?.state) === 'QUANTUM_TRAVEL_STATE_TRAVELING',
    target: loc(quantum?.destination),
    eta: eta !== undefined && eta >= 0 ? eta * 1000 : null,
    speed: num(obj(obj(ship?.flight)?.instruments)?.speed) ?? null,
    // A gap in the path means it cannot be trusted.
    path: path.every((p): p is Loc => !!p) ? path : [],
  }
}

const flat = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()

const isSystem = (l: Loc) => /SolarSystem$/i.test(l.id)
const isStar = (l: Loc) => /Star$/i.test(l.id)
const isGateway = (l: Loc) => /^RR_JP_/i.test(l.id) || /\bGateway$/i.test(l.name)

const WORLDS = new Set<DesktopPlaceKind | undefined>(['system', 'star', 'planet', 'moon', 'belt'])

export interface Arrival {
  loc: Loc
  place: DesktopPlace | null
  // The path that leads to `loc`.
  above: Loc[]
}

// Names are not unique: there is a Nyx Gateway in both Stanton and Pyro. An ambiguous name finds nothing.
export function findPlace(places: DesktopPlace[], l: Loc, above: Loc[]): DesktopPlace | null {
  if (isSystem(l)) return places.find((p) => p.kind === 'system' && flat(l.id).startsWith(flat(p.name))) ?? null
  const name = flat(l.name)
  if (!name) return null
  // Drops the qualifier from "Jumptown (Yela)".
  const bare = (p: DesktopPlace) => flat(p.name.replace(/\s*\([^)]*\)$/, ''))
  const root = above[0]
  const inSystem = (p: DesktopPlace) => !root || !p.system || flat(root.id).startsWith(flat(p.system)) || flat(root.name).startsWith(flat(p.system))
  const around = places.filter((p) => p.kind && p.kind !== 'system' && inSystem(p))
  let found = around.filter((p) => bare(p) === name || flat(p.name) === name || p.aliases?.some((a) => flat(a) === name))
  // The game says "Shady Glen Farms" for "Shady Glen".
  if (!found.length) found = around.filter((p) => !WORLDS.has(p.kind) && bare(p).length >= 8 && name.startsWith(bare(p)))
  if (found.length < 2) return found[0] ?? null
  // A place's own name wins over an alias.
  const own = found.filter((p) => flat(p.name) === name)
  if (own.length === 1) return own[0]
  const near = found.filter((p) => p.parent && above.some((a) => flat(a.name) === flat(p.parent!)))
  return near.length === 1 ? near[0] : null
}

// A clinic or a hangar inside a known station counts as that station.
function arrivalAt(path: Loc[], places: DesktopPlace[]): Arrival | null {
  const steps = path.map((l, i) => ({ loc: l, above: path.slice(0, i), place: findPlace(places, l, path.slice(0, i)) }))
  return steps.find((s) => s.place && !WORLDS.has(s.place.kind)) ?? [...steps].reverse().find((s) => s.loc.name) ?? null
}

export type ArrivalCue =
  // The title starts growing, to land in `ms`.
  | { type: 'approach'; arrival: Arrival; ms: number }
  // The approach stopped short.
  | { type: 'cancel' }
  | { type: 'arrive'; arrival: Arrival }

const STEADY_MS = 500
export const APPROACH_MS = 800
const SETTLE_MS = 8000
const COOLDOWN_MS = 60_000
const TUNNEL_MS = 30_000
const TUNNEL_SPEED = 500

const keyOf = (a: Arrival) => a.place?.slug ?? a.loc.id

export class ArrivalWatch {
  // The last known path, announced or not.
  private here: string[] | null = null
  private next: { key: string; since: number } | null = null
  // Arrived while the drive still pushes.
  private held = false
  private growing: { arrival: Arrival; end: number } | null = null
  private quietUntil = 0
  private seen = new Map<string, number>()
  // The path changes inside the jump tunnel, before the arrival at its end.
  private tunnel: { system: Loc; since: number; fast: number } | null = null
  private outOf: string | null = null
  private last: Loc[] = []

  constructor(
    public places: DesktopPlace[],
    public approach = true,
  ) {}

  step(s: ArrivalSample, now: number): ArrivalCue | null {
    if (!s.playing) return this.lost()
    const grow = this.grow(s, now)
    if (grow) return grow
    const steady = this.next
    this.next = null
    if (!s.path.length) return null
    this.last = s.path
    const ids = s.path.map((l) => l.id)
    // The first known path is where the player already was.
    if (!this.here || s.menu) {
      this.here = ids
      this.tunnel = null
      this.held = false
      return null
    }
    if (this.here[0] !== ids[0] && isSystem(s.path[0]) && /SolarSystem$/i.test(this.here[0])) return this.through(s, ids, now)
    this.tunnel = null

    if (ids.join('>') === this.here.join('>')) {
      if (!this.held || s.traveling) return null
      this.held = false
      return this.arrive(s.path, now)
    }
    const key = ids.join('>')
    const since = steady?.key === key ? steady.since : now
    if (now - since < STEADY_MS) {
      this.next = { key, since }
      return null
    }
    const before = this.here
    this.here = ids
    this.held = false
    // Leaving a station for its planet is not an arrival.
    if (ids.every((id, i) => id === before[i])) return null
    // The tunnel ends beside a gateway. The system was the arrival.
    if (this.outOf === ids[0]) {
      const end = s.path[s.path.length - 1]
      if (s.path.length === 1 || isStar(end) || isGateway(end)) return null
      this.outOf = null
    }
    if (s.traveling) {
      this.held = true
      return null
    }
    return this.arrive(s.path, now, before)
  }

  current(): Arrival | null {
    return arrivalAt(this.last, this.places)
  }

  private lost(): ArrivalCue | null {
    const cut = this.growing
    this.here = this.next = this.growing = this.tunnel = this.outOf = null
    this.held = false
    this.quietUntil = 0
    return cut ? { type: 'cancel' } : null
  }

  private grow(s: ArrivalSample, now: number): ArrivalCue | null {
    const g = this.growing
    if (g) {
      if (!s.traveling) {
        this.growing = null
        // The drive let go long before its time: an interdiction.
        if (g.end - now > 400) return { type: 'cancel' }
        this.quietUntil = now + SETTLE_MS
        return this.cue(g.arrival, now)
      }
      const late = s.eta !== null && now + s.eta - g.end > 400
      if (!late && s.target?.id === g.arrival.loc.id) return null
      this.growing = null
      return { type: 'cancel' }
    }
    if (!this.approach || !this.here || s.menu || !s.traveling || !s.target?.name || s.eta === null) return null
    if (s.eta > APPROACH_MS || s.eta < 150) return null
    const arrival = { loc: s.target, above: s.path, place: findPlace(this.places, s.target, s.path) }
    if (this.recent(arrival, now)) return null
    this.growing = { arrival, end: now + s.eta }
    return { type: 'approach', arrival, ms: s.eta }
  }

  private through(s: ArrivalSample, ids: string[], now: number): ArrivalCue | null {
    const system = s.path[0]
    if (this.tunnel?.system.id !== system.id) this.tunnel = { system, since: now, fast: 0 }
    const t = this.tunnel
    // Out of the tunnel, the ship reports a normal speed again.
    t.fast = !s.menu && !s.traveling && s.speed !== null && s.speed > TUNNEL_SPEED && s.speed < 1e30 ? t.fast + 1 : 0
    const over = now - t.since >= TUNNEL_MS
    if (!over && (now - t.since < STEADY_MS || t.fast < 2)) return null
    this.here = ids
    this.tunnel = null
    this.outOf = system.id
    if (over) return null
    return this.cue({ loc: system, above: [], place: findPlace(this.places, system, []) }, now)
  }

  private arrive(path: Loc[], now: number, before: string[] = []): ArrivalCue | null {
    const arrival = arrivalAt(path, this.places)
    if (!arrival || before.includes(arrival.loc.id) || now < this.quietUntil) return null
    return this.cue(arrival, now)
  }

  private recent(a: Arrival, now: number) {
    return now - (this.seen.get(keyOf(a)) ?? -Infinity) < COOLDOWN_MS
  }

  private cue(arrival: Arrival, now: number): ArrivalCue | null {
    if (this.recent(arrival, now)) return null
    this.seen.set(keyOf(arrival), now)
    return { type: 'arrive', arrival }
  }
}

export interface ArrivalCard {
  title: string
  // The title shows "HUR-L3", with the station's full name above it.
  full: string | null
  kind: DesktopPlaceKind | null
  where: string[]
  // Null when nothing is known.
  count: { of: 'places' | 'services'; n: number } | null
  services: { id: PlaceService; n: number | null }[]
  safe: boolean
}

const LAGRANGE = /^([A-Z]{3}-L\d)\s+(.+)$/

export function arrivalCard({ loc: l, place, above }: Arrival): ArrivalCard {
  const name = (place && place.kind !== 'belt' ? place.name.replace(/\s*\([^)]*\)$/, '') : l.name) || l.name || l.id
  const cut = LAGRANGE.exec(name)
  const world = WORLDS.has(place?.kind)
  const n = PLACE_SERVICES.flatMap((id) => (place?.services?.[id] ? [{ id, n: place.services[id]! }] : []))
  if (world) n.sort((a, b) => b.n - a.n)
  const where = place
    ? [place.parent, place.system]
    : [[...above].reverse().find((a) => !isSystem(a) && !isStar(a) && a.name)?.name, above.find(isSystem)?.name.replace(/\s+System$/i, '')]
  const count = world ? (place?.places ?? 0) : n.length
  return {
    title: cut ? cut[1] : name,
    full: cut ? cut[2] : null,
    kind: place?.kind ?? (isSystem(l) ? 'system' : null),
    where: where.filter((w): w is string => !!w && w !== name),
    count: count ? { of: world ? 'places' : 'services', n: count } : null,
    services: n.map((x) => ({ id: x.id, n: world ? x.n : null })),
    safe: !world && place?.armistice === true,
  }
}
