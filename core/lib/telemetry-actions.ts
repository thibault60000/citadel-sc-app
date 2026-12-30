import { shipOf } from './telemetry-read'
import type { Deploy, FlightAssist, TelemetryView, WeaponSetting } from './telemetry-view'

export interface ShipFunction {
  id: string
  // Action names change with patches, so on, off and toggle are found by their ending.
  find?: RegExp
  // Empty when the game only has a toggle.
  on: string
  off: string
  toggle?: string
  // Null when unknown, or when the ship lacks it.
  read: (v: TelemetryView) => boolean | null
}

const deployed = (d: Deploy | undefined): boolean | null =>
  d === 'deployed' || d === 'deploying' ? true : d === 'retracted' || d === 'retracting' ? false : null

export const SHIP_FUNCTIONS: ShipFunction[] = [
  { id: 'gear', on: 'v_deploy_landing_system', off: 'v_retract_landing_system', toggle: 'v_toggle_landing_system', read: (v) => deployed(shipOf(v)?.gear) },
  { id: 'lights', on: 'v_lights_on', off: 'v_lights_off', toggle: 'v_lights', read: (v) => shipOf(v)?.lights ?? null },
  {
    id: 'nav',
    on: 'v_master_mode_set_nav',
    off: 'v_master_mode_set_scm',
    toggle: 'v_master_mode_cycle',
    read: (v) => {
      const m = shipOf(v)?.masterMode
      return m === 'navigation' ? true : m === 'scm' ? false : null
    },
  },
  { id: 'vtol', on: 'v_vtol_on', off: 'v_vtol_off', toggle: 'v_vtol_toggle', read: (v) => deployed(shipOf(v)?.vtol) },
  {
    id: 'decoupled',
    on: 'v_ifcs_vector_decoupling_on',
    off: 'v_ifcs_vector_decoupling_off',
    toggle: 'v_ifcs_vector_decoupling_toggle',
    read: (v) => {
      const c = shipOf(v)?.assists?.ifcs_coupled
      return c === null || c === undefined ? null : !c
    },
  },
  { id: 'gsafe', on: 'v_ifcs_gsafe_on', off: 'v_ifcs_gsafe_off', toggle: 'v_ifcs_toggle_gforce_safety', read: (v) => shipOf(v)?.assists?.ifcs_g_safe ?? null },
  {
    id: 'proximity',
    on: 'v_ifcs_proximity_assist_on',
    off: 'v_ifcs_proximity_assist_off',
    toggle: 'v_ifcs_proximity_assist_toggle',
    read: (v) => shipOf(v)?.assists?.ifcs_proximity_assist ?? null,
  },
  {
    id: 'night',
    on: 'v_light_amplification_on',
    off: 'v_light_amplification_off',
    toggle: 'v_light_amplification_toggle',
    read: (v) => (shipOf(v) ? shipOf(v)!.nightVision : null),
  },
  { id: 'power', on: 'v_power_set_on', off: 'v_power_set_off', toggle: 'v_power_toggle', read: (v) => shipOf(v)?.power?.powerplants ?? null },
  {
    id: 'engines',
    on: 'v_power_set_thrusters_on',
    off: 'v_power_set_thrusters_off',
    toggle: 'v_power_toggle_thrusters',
    read: (v) => shipOf(v)?.power?.engines ?? null,
  },
  {
    id: 'shields',
    on: 'v_power_set_shields_on',
    off: 'v_power_set_shields_off',
    toggle: 'v_power_toggle_shields',
    read: (v) => shipOf(v)?.power?.shield_generators ?? null,
  },
  {
    id: 'weapons',
    on: 'v_power_set_weapons_on',
    off: 'v_power_set_weapons_off',
    toggle: 'v_power_toggle_weapons',
    read: (v) => shipOf(v)?.power?.weapons ?? null,
  },
  // Toggle only, so it is sent only when the state is known.
  { id: 'esp', on: '', off: '', toggle: 'v_ifcs_toggle_esp', read: (v) => shipOf(v)?.assists?.ifcs_esp ?? null },
  {
    id: 'hud',
    on: 'v_flight_advanced_hud_on',
    off: 'v_flight_advanced_hud_off',
    toggle: 'v_flight_advanced_hud_toggle',
    read: (v) => {
      const s = shipOf(v)
      if (!s?.hud) return null
      return s.masterMode === 'navigation' ? s.hud.advancedNav : s.hud.advancedScm
    },
  },
  { id: 'transform', on: 'v_transform_deploy', off: 'v_transform_retract', toggle: 'v_transform_cycle', read: (v) => deployed(shipOf(v)?.transform) },
  {
    id: 'qdrive',
    on: '',
    off: '',
    toggle: 'v_toggle_qdrive_engagement',
    read: (v) => {
      const q = shipOf(v)?.quantum?.state
      return q === 'off' ? false : q === 'idle' || q === 'aligning' || q === 'traveling' || q === 'cooldown' ? true : null
    },
  },
]

const weaponsOf = (v: TelemetryView) => (v.weapons && !v.weapons.stale ? v.weapons : null)
const assist = (k: FlightAssist) => (v: TelemetryView) => shipOf(v)?.assists?.[k] ?? null
const weapon = (k: WeaponSetting) => (v: TelemetryView) => weaponsOf(v)?.settings[k] ?? null
const found = (find: RegExp, read: ShipFunction['read'], id: string): ShipFunction => ({ id, find, on: '', off: '', read })

export const ASSIST_FUNCTIONS: ShipFunction[] = [
  found(/speed_limiter/, assist('ifcs_speed_limiter'), 'limiter'),
  found(/gravity_comp/, assist('ifcs_gravity_compensation'), 'gravity'),
  found(/ifcs_stability/, assist('ifcs_stability'), 'stability'),
  found(/wind_comp/, assist('ifcs_wind_compensation'), 'wind'),
  found(/ifcs_command/, assist('ifcs_command_behaviour'), 'command'),
  found(/ifcs_core/, assist('ifcs_core'), 'core'),
]

export const GUNNERY_FUNCTIONS: ShipFunction[] = [
  found(/^v_weapon.*gimbal|^v_.*toggle_weapon_gimbal/, weapon('gimbals_locked'), 'gimbal'),
  found(/stagger/, weapon('staggered_fire'), 'stagger'),
  found(/pip.*lag|lag.*pip/, weapon('use_lag_pips'), 'lag'),
  found(/pip.*(single|combin)|(single|combin).*pip/, weapon('use_single_pips'), 'single'),
  found(/pip.*fad|fad.*pip/, weapon('use_fading_pips'), 'fading'),
  found(/prec(ision)?_line/, weapon('precision_lines'), 'precision'),
  found(/weapon.*(ui_scale|magnif)/, weapon('magnified_ui'), 'magnified'),
]

export function bindFunction(f: ShipFunction, available: ReadonlySet<string>): ShipFunction {
  if (!f.find) return f
  const names = [...available].filter((n) => f.find!.test(n)).sort()
  const on = names.find((n) => /_(on|enable|enabled)$/.test(n)) ?? ''
  const off = names.find((n) => /_(off|disable|disabled)$/.test(n)) ?? ''
  const toggle = names.find((n) => /toggle|cycle/.test(n)) ?? (names.length === 1 && !on && !off ? names[0] : undefined)
  return { ...f, on, off, toggle }
}

export const OPERATOR_MODES: { id: string; action: string }[] = [
  { id: 'flight', action: 'v_set_flight_mode' },
  { id: 'combat', action: 'v_set_guns_mode' },
  { id: 'scanning', action: 'v_set_scan_mode' },
  { id: 'quantum_navigation', action: 'v_set_quantum_mode' },
  { id: 'mining', action: 'v_set_mining_mode' },
  { id: 'salvage', action: 'v_set_salvage_mode' },
  { id: 'refuel', action: 'v_set_refuel_mode' },
]

// A toggle sent on an unknown state could do the opposite.
export function actionFor(f: ShipFunction, want: boolean, current: boolean | null, available: ReadonlySet<string>): string | null {
  if (current === want) return null
  const explicit = want ? f.on : f.off
  if (explicit && available.has(explicit)) return explicit
  if (f.toggle && current !== null && available.has(f.toggle)) return f.toggle
  return null
}

// The Rust side has the same lists and checks again before sending.
export const BLOCKED_ACTIONS: ReadonlySet<string> = new Set(['v_self_destruct'])
export const SENSITIVE_ACTIONS: ReadonlySet<string> = new Set([
  'v_eject',
  'v_emergency_exit',
  'v_power_set_off',
  'v_power_toggle',
  'v_open_all_doors',
  'v_toggle_all_doors',
  'v_unlock_all_doors',
  'v_unlock_all_ports',
  'v_toggle_all_doorlocks',
  'v_toggle_all_portlocks',
])
export const HOLD_MS = 1200

export interface GameAction {
  name: string
  category: string
  holdable: boolean
}

export type ActionGroup =
  'flight' | 'power' | 'lights' | 'ship' | 'weapons' | 'mining' | 'salvage' | 'scanning' | 'seat' | 'player' | 'headset' | 'emotes' | 'other'
const ACTION_GROUPS: ActionGroup[] = [
  'flight',
  'power',
  'lights',
  'ship',
  'weapons',
  'mining',
  'salvage',
  'scanning',
  'seat',
  'player',
  'headset',
  'emotes',
  'other',
]

const CATEGORY_GROUP: Record<string, ActionGroup> = {
  spaceship_movement: 'flight',
  spaceship_quantum: 'flight',
  spaceship_radar: 'flight',
  spaceship_power: 'power',
  lights_controller: 'lights',
  spaceship_general: 'ship',
  spaceship_docking: 'ship',
  spaceship_target_hailing: 'ship',
  seat_general: 'seat',
  player: 'player',
  player_emotes: 'emotes',
}

// The categories of newer actions are not reliable, so the name comes first.
const NAME_GROUP: [RegExp, ActionGroup][] = [
  [/mining|consumable|volatile|atls/, 'mining'],
  [/salvage|tractor|beam_spacing|focus_.*head/, 'salvage'],
  [/scan/, 'scanning'],
  [/weapon|pip|gimbal|stagger|precision_line/, 'weapons'],
  [/(^|_)(vr|hmd|headtrack|head_track|theat(er|re)|foip|recenter)(_|$)|view_own_player/, 'headset'],
  [/helmet|pit_|inventory/, 'player'],
]

export const groupOf = (a: GameAction): ActionGroup => NAME_GROUP.find(([re]) => re.test(a.name))?.[1] ?? CATEGORY_GROUP[a.category] ?? 'other'

// The game lists axis actions but answers FILTERED.
const AXIS =
  /(^v_(pitch|yaw|roll)$|^v_strafe_(longitudinal|lateral|vertical|forward|back|left|right|up|down)$|_(abs|rel|axis)$|(^|_)axis(_|$)|_throttle$|_power_(inc|dec)rease$)/
export const isAxisAction = (name: string) => AXIS.test(name)

export function visibleActions(actions: GameAction[], sensitiveAllowed: boolean, group?: ActionGroup): { group: ActionGroup; actions: GameAction[] }[] {
  const shown = actions.filter((a) => !BLOCKED_ACTIONS.has(a.name) && (sensitiveAllowed || !SENSITIVE_ACTIONS.has(a.name)) && (!group || groupOf(a) === group))
  return ACTION_GROUPS.map((group) => ({ group, actions: shown.filter((a) => groupOf(a) === group).sort((x, y) => x.name.localeCompare(y.name)) })).filter(
    (g) => g.actions.length,
  )
}

export const readableAction = (name: string) => name.replace(/^(emote_|v_)/, '').replace(/_/g, ' ')

export type ActionAnswer = 'ok' | 'refused' | 'unknown' | 'busy' | 'unsupported' | 'offline' | 'blocked' | 'locked' | 'failed'
export function answerOf(status: string): ActionAnswer {
  switch (status) {
    case 'TRIGGER_GAME_ACTION_STATUS_OK':
      return 'ok'
    case 'TRIGGER_GAME_ACTION_STATUS_UNKNOWN_ACTION':
    case 'NOT_IN_CATALOG':
      return 'unknown'
    case 'TRIGGER_GAME_ACTION_STATUS_MAP_INACTIVE':
    case 'TRIGGER_GAME_ACTION_STATUS_FILTERED':
    case 'TRIGGER_GAME_ACTION_STATUS_HOLD_NOT_ALLOWED':
      return 'refused'
    case 'TRIGGER_GAME_ACTION_STATUS_RATE_LIMITED':
    case 'TOO_FAST':
      return 'busy'
    case 'UNIMPLEMENTED':
      return 'unsupported'
    // The passphrase is missing, or the game made a new one.
    case 'UNAUTHENTICATED':
    case 'PERMISSION_DENIED':
      return 'locked'
    case 'NOT_CONNECTED':
    case 'UNAVAILABLE':
    case 'DEADLINE_EXCEEDED':
      return 'offline'
    case 'BLOCKED':
    case 'SENSITIVE_DISABLED':
    case 'NEEDS_CONFIRMATION':
      return 'blocked'
    default:
      return 'failed'
  }
}
