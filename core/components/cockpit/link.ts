import type { ActionAnswer, GameAction, Stamped, TelemetryState, TelemetryView, Moment, ShipFunction } from '../../lib/telemetry'
import type { GlyphName } from './glyphs'

export type KeyState = 'on' | 'off' | 'unknown' | 'none'

export interface TelemetryCfg {
  enabled: boolean
  actions: boolean
  perf: boolean
}

export type Phase =
  | 'disabled'
  | 'checking'
  | 'unavailable'
  | 'connecting'
  | 'connected'
  | 'streaming'
  | 'reconnecting'
  | 'incompatible-schema'
  // The detail is `missing` or `rejected`.
  | 'locked'
  | 'error'

export interface SchemaInfo {
  source: string
  build: string
  sections: string[]
}

export interface Report {
  phase: Phase
  detail: string | null
  address: string
  schema: SchemaInfo
  frames: number
  unknownFields: number
  decodeErrors: number
  lastFrameAt: number | null
  since: number
  recording: string | null
  // Whether a passphrase is saved. It never leaves the native side.
  passphrase?: boolean
}

export interface LogDiagnosis {
  hasLog: boolean
  cfgEnabled: boolean | null
  cfgActions: boolean | null
  registered: boolean
  listening: string | null
  // "Local Services Access" is set to External, so the whole network can read and control the game.
  external?: boolean
  component: boolean
  fileVersion: string | null
  build: string | null
}

export interface Diagnosis {
  cfg: TelemetryCfg | null
  version: string | null
  log: LogDiagnosis
  schema: SchemaInfo
  report: Report
}

export interface Catalog {
  actions: GameAction[]
  at: number
  build: string
  // Listed by the game but refused, like the axes.
  refused?: string[]
}

export interface Outcome {
  ok: boolean
  status: string
  message: string
}

export interface LogEntry extends Outcome {
  at: number
  name: string
  source: string
}

export interface MomentSeen {
  kind: Moment | 'event'
  // A GAME_EVENT_TYPE_ name, when `kind` is "event".
  event?: string
  at: number
}

export interface Telemetry {
  report: Report | null
  view: TelemetryView
  state: TelemetryState
  // Frames per second.
  rate: number
  timeline: MomentSeen[]
  catalog: Catalog | null
  log: LogEntry[]
  last: Stamped | null
  refreshCatalog: () => Promise<void>
  trigger: (name: string, opts?: { confirmed?: boolean; holdMs?: number }) => Promise<Outcome>
  retry: () => void
  demo: boolean
}

export interface ShipKey {
  fn: ShipFunction
  label: string
  glyph: GlyphName
  state: KeyState
  pending: boolean
  late: boolean
  // True when a press can be sent now.
  ready: boolean
  press: () => void
}

export interface Acts {
  // Also true while the game's list is unknown.
  has: (name: string) => boolean
  can: (name: string) => boolean
  sensitive: (name: string) => boolean
  send: (name: string, opts?: { holdMs?: number }) => void
  flash: (name: string) => 'ok' | 'ko' | null
  answer: (name: string) => ActionAnswer | null
}
