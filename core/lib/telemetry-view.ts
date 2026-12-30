import type { GameEventSeen } from './telemetry-state'

export type Deploy = 'deployed' | 'retracted' | 'deploying' | 'retracting' | 'none' | 'unknown'

export type Light = 'nominal' | 'off' | 'minor' | 'minor-flash' | 'major' | 'major-flash' | 'unknown'
export const ANNUNCIATORS = ['pwr', 'thr', 'shld', 'wpn', 'cool', 'qdrv', 'radr', 'prox', 'hit', 'misl'] as const
export type AnnunciatorId = (typeof ANNUNCIATORS)[number]

export const POWER_SYSTEMS = [
  'powerplants',
  'engines',
  'shield_generators',
  'shield_emitters',
  'weapons',
  'coolers',
  'sensors',
  'life_support',
  'gravity_generators',
] as const
export type PowerSystem = (typeof POWER_SYSTEMS)[number]

export const FLIGHT_ASSISTS = [
  'ifcs_coupled',
  'ifcs_g_safe',
  'ifcs_esp',
  'ifcs_proximity_assist',
  'ifcs_proximity_assist_landing',
  'ifcs_cruise_mode',
  'ifcs_speed_limiter',
  'ifcs_gravity_compensation',
  'ifcs_stability',
  'ifcs_wind_compensation',
  'ifcs_command_behaviour',
  'ifcs_core',
] as const
export type FlightAssist = (typeof FLIGHT_ASSISTS)[number]

export interface Gauge {
  current: number
  max: number
  // Null when the maximum is unknown.
  ratio: number | null
}

export interface Block {
  at: number
  stale: boolean
}

export interface ShipView extends Block {
  name: string | null
  className: string | null
  manufacturer: string | null
  type: string | null
  lights: boolean
  landed: boolean
  gear: Deploy
  vtol: Deploy
  transform: Deploy
  masterMode: string | null
  spooled: boolean
  power: Record<PowerSystem, boolean> | null
  annunciators: Record<AnnunciatorId, Light> | null
  // Null when not sent.
  assists: Record<FlightAssist, boolean | null> | null
  nightVision: boolean
  hud: { advancedScm: boolean; advancedNav: boolean; labels: boolean; coursePrediction: boolean; spacebrakeBoost: boolean; gsafeOffByBoost: boolean } | null
  instruments: {
    speed: number
    hydrogen: number | null
    quantum: number | null
    g: Gauge | null
    boost: { engaged: boolean; output: number; reserves: number; critical: boolean }
    // Null when landed or too far from a surface, which the game sends as FLT_MAX.
    altitude: number | null
    radarAltitude: number
    vsi: number
    density: number
    heading: number
  } | null
  shields: { level: number; faces: number[] } | null
  // The game has never been seen sending these.
  doors: { open: boolean | null; locked: boolean | null } | null
  hull: number | null
  quantum: {
    state: string
    spool: number
    calibration: number
    destination: string | null
    eta: number | null
    distance: number | null
  } | null
}

export interface PlayerView extends Block {
  name: string | null
  locomotion: string | null
  role: string | null
  seat: string | null
  mode: string | null
  balance: number | null
  crimeStat: number
  location: { path: string[]; jurisdiction: string | null; armistice: boolean } | null
  contract: { title: string; giver: string | null; objective: string | null; done: number; total: number; endsAt: number | null } | null
  vitals: {
    health: Gauge | null
    oxygen: Gauge | null
    hunger: Gauge | null
    thirst: Gauge | null
    bodyTemp: Gauge | null
    heartRate: number
    gravity: number
    pressure: number
    intoxication: number
  } | null
  env: { temperature: number; radiation: number; breathable: boolean } | null
}

export interface WeaponsView extends Block {
  preset: { index: number; name: string | null }
  weapons: { name: string; powered: boolean; ready: boolean; inPreset: boolean }[]
  countermeasures: { type: string; amount: number }[]
  gimbalsLocked: boolean
  settings: Record<WeaponSetting, boolean>
}

export const WEAPON_SETTINGS = [
  'gimbals_locked',
  'staggered_fire',
  'precision_lines',
  'magnified_ui',
  'fallback_convergence_distance',
  'use_lag_pips',
  'use_single_pips',
  'use_fading_pips',
] as const
export type WeaponSetting = (typeof WEAPON_SETTINGS)[number]

export interface GameView extends Block {
  state: string | null
  menuOpen: boolean
  mode: string | null
  universeTime: number | null
  perf: {
    fps: number
    frameMs: number
    mainMs: number
    renderMs: number
    gpuMs: number | null
    vram: { used: number; budget: number } | null
    ping: number | null
    loss: number | null
    inBps: number | null
    outBps: number | null
    serverFps: number | null
    serverFrameMs: [number, number] | null
    hitches: number | null
    shard: string | null
  } | null
}

export interface Axis {
  resistance: number
  damping: number
}
interface FeedbackView extends Block {
  gunfire: number
  stickShaker: number
  angular: { x: Axis; y: Axis; z: Axis }
  linear: { x: Axis; y: Axis; z: Axis }
}

export interface TelemetryView {
  ship: ShipView | null
  player: PlayerView | null
  weapons: WeaponsView | null
  game: GameView | null
  turret: (Block & { nightVision: boolean }) | null
  feedback: FeedbackView | null
  events: GameEventSeen[]
  // Seated in a ship or vehicle, with fresh data.
  aboard: boolean
  ground: boolean
}
