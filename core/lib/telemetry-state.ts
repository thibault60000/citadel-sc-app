export type Obj = Record<string, unknown>
export interface Stamped {
  at: number
  frame: Obj
}

export const STALE_MS = 3000

export const obj = (x: unknown): Obj | undefined => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : undefined)
export const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)
// Inside a section, a missing key has its proto3 default.
export const num0 = (x: unknown): number => num(x) ?? 0
export const str = (x: unknown): string | undefined => (typeof x === 'string' && x !== '' ? x : undefined)
export const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])

export interface Section {
  value: Obj
  at: number
}

export interface GameEventSeen {
  type: string
  at: number
}

export interface TelemetryState {
  sections: Record<string, Section>
  events: GameEventSeen[]
  frames: number
  lastAt: number | null
  lastSeq: number | null
  // Gaps in the sequence numbers.
  lost: number
  // How many times each key path was received.
  paths: Record<string, number>
}

export const emptyState = (): TelemetryState => ({ sections: {}, events: [], frames: 0, lastAt: null, lastSeq: null, lost: 0, paths: {} })

const MAX_EVENTS = 40
const MAX_PATHS = 600

function walk(value: unknown, prefix: string, out: Record<string, number>) {
  const o = obj(value)
  if (o) {
    for (const [k, v] of Object.entries(o)) walk(v, prefix ? `${prefix}.${k}` : k, out)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((v) => walk(v, `${prefix}[]`, out))
    if (value.length === 0) out[`${prefix}[]`] = (out[`${prefix}[]`] ?? 0) + 1
    return
  }
  if (prefix in out || Object.keys(out).length < MAX_PATHS) out[prefix] = (out[prefix] ?? 0) + 1
}

// Frames are partial: a missing section keeps its last value.
export function merge(state: TelemetryState, batch: Stamped[]): TelemetryState {
  if (!batch.length) return state
  const next: TelemetryState = { ...state, sections: { ...state.sections }, events: state.events, paths: { ...state.paths } }
  for (const { at, frame } of batch) {
    next.frames++
    next.lastAt = at
    for (const [name, value] of Object.entries(frame)) {
      const v = obj(value)
      if (!v) continue
      if (name === 'events') {
        const types = list(v.events)
          .map((e) => str(obj(e)?.type))
          .filter((x): x is string => !!x)
        if (types.length) next.events = [...types.map((type) => ({ type, at })).reverse(), ...next.events].slice(0, MAX_EVENTS)
      } else {
        next.sections[name] = { value: v, at }
      }
      walk(v, name, next.paths)
    }
    const seq = num(obj(frame.header)?.sequence) ?? (typeof obj(frame.header)?.sequence === 'string' ? Number(obj(frame.header)?.sequence) : undefined)
    if (seq !== undefined && Number.isFinite(seq)) {
      if (next.lastSeq !== null && seq > next.lastSeq + 1) next.lost += seq - next.lastSeq - 1
      next.lastSeq = seq
    }
  }
  return next
}

export const isStale = (s: Section | undefined, now: number, ms = STALE_MS) => !s || now - s.at > ms
