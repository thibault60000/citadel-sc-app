// A simulated session for the previews: 90 seconds of landing, flight, quantum jump and combat.
import { ship } from './demoShip'

export { demoActions, demoTrigger } from './demoShip'

type Obj = Record<string, unknown>
const started = Date.now()

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export interface DemoOpts {
  ground?: boolean
  foot?: boolean
  loc?: string | null
}

interface Moment {
  t: number
  phase: number
  isFoot: boolean
  isGround: boolean
  flying: boolean
  jumping: boolean
}

function momentOf(t: number, opts?: DemoOpts): Moment {
  const isFoot = !!opts?.foot
  const isGround = !isFoot && !!opts?.ground
  const phase = t % 90
  const inShip = !isFoot && !isGround
  return { t, phase, isFoot, isGround, flying: isGround || (inShip && phase >= 10 && phase < 80), jumping: inShip && phase >= 35 && phase < 55 }
}

// Damage piled up by one shot per second between two moments.
const shots = (phase: number, from: number, to: number, each: number) => Math.max(0, Math.min(Math.floor(phase) - from, to - from)) * each
const available = (on: boolean) => ({ enabled: true, active: on })
const annunciator = (ok: boolean, bad = 'ANNUNCIATOR_STATE_MINOR_ON') => (ok ? 'ANNUNCIATOR_STATE_NOMINAL' : bad)

function quantumOf(m: Moment): Obj {
  const { phase, flying, jumping } = m
  if (!jumping) return { state: flying ? 'QUANTUM_TRAVEL_STATE_IDLE' : 'QUANTUM_TRAVEL_STATE_OFF' }
  return {
    state: 'QUANTUM_TRAVEL_STATE_TRAVELING',
    eta_seconds: 55 - phase,
    remaining_distance_m: (55 - phase) * 2.1e8,
    spool_ratio: 1,
    calibration_ratio: 1,
    destination: { id: 'Stanton2b', display_name: 'Daymar' },
  }
}

function speedOf({ t, isGround, flying, jumping }: Moment): number {
  if (isGround) return 24 + 9 * Math.sin(t * 0.4)
  return flying && !jumping ? 120 + 60 * Math.sin(t * 0.3) : 0
}

function vehicleOf(m: Moment): Obj {
  const { t, phase, isGround, flying, jumping } = m
  // Shots hit the front face, then the right side and the hull. The shields recover afterwards.
  const back = Math.max(0, phase - 70) * 0.04
  const faces = [0.95 - shots(phase, 58, 64, 0.09) + back, 0.88, 1, 0.76 - shots(phase, 63, 67, 0.12) + back].map((x) => Math.max(0, Math.min(1, x)))
  const hull = Math.min(0.93, 0.93 - shots(phase, 64, 67, 0.05) + Math.max(0, phase - 75) * 0.02)

  return {
    state: {
      name: isGround ? 'TMBL_Cyclone_877343717548' : 'AEGS_Avenger_Titan_877343717547',
      class_name: isGround ? 'TMBL_Cyclone' : 'AEGS_Avenger_Titan',
      manufacturer: isGround ? 'Tumbril Land Systems' : 'Aegis Dynamics',
      type: isGround ? 'VEHICLE_TYPE_GROUND' : 'VEHICLE_TYPE_SPACESHIP',
      ...(ship.lights || isGround ? { lights_enabled: true } : {}),
      annunciators: {
        pwr: annunciator(ship.power, 'ANNUNCIATOR_STATE_MAJOR_ON'),
        wpn: annunciator(ship.weapons),
        thr: annunciator(ship.engines),
        shld: annunciator(ship.shields, 'ANNUNCIATOR_STATE_MINOR_FLASHING'),
        cool: 'ANNUNCIATOR_STATE_OFF',
        qdrv: jumping ? 'ANNUNCIATOR_STATE_NOMINAL' : 'ANNUNCIATOR_STATE_OFF',
        radr: 'ANNUNCIATOR_STATE_NOMINAL',
        prox: 'ANNUNCIATOR_STATE_NOMINAL',
        hit: phase > 58 && phase < 67 ? 'ANNUNCIATOR_STATE_MAJOR_FLASHING' : 'ANNUNCIATOR_STATE_NOMINAL',
        misl: 'ANNUNCIATOR_STATE_NOMINAL',
      },
      flight: {
        state: {
          is_landed: !flying,
          gear: ship.gear || !flying ? 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED' : 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED',
        },
        settings: {
          ifcs_coupled: available(!ship.decoupled),
          ifcs_g_safe: available(ship.gsafe),
          ifcs_esp: available(ship.esp),
          ifcs_proximity_assist: available(ship.proximity),
          ifcs_proximity_assist_landing: available(true),
          ifcs_cruise_mode: {},
          ifcs_speed_limiter: available(ship.limiter),
          ifcs_gravity_compensation: available(ship.gravity),
          ifcs_stability: available(ship.stability),
          ifcs_core: available(true),
          course_prediction: true,
          ...(ship.hud ? { advanced_hud_enabled_scm: true, advanced_hud_enabled_nav: true } : {}),
          advanced_hud_labels: true,
          ifcs_spacebreak_enables_boost: true,
          ...(ship.night ? { flight_light_amplification: true } : {}),
        },
        instruments: {
          speed: speedOf(m),
          hydrogen_fuel: 0.98 - 0.4 * (phase / 90),
          quantum_fuel: phase < 55 ? 1 - 0.3 * (Math.max(0, phase - 35) / 20) : 0.7,
          g_meter: { current: flying ? 1 + 0.8 * Math.abs(Math.sin(t * 0.7)) : 1, max: 3.4 },
          boost: { reserves: 0.6 + 0.4 * Math.abs(Math.cos(t * 0.2)), ...(flying && Math.sin(t * 0.2) > 0.9 ? { engaged: true } : {}) },
          altitude: flying && !jumping ? 1200 + 600 * Math.sin(t * 0.1) : 3.4028235e38,
          radar_altitude: flying ? 800 + 400 * Math.sin(t * 0.1) : 4.48,
          vertical_speed_indicator: flying ? 12 * Math.cos(t * 0.1) : 0,
          atmospheric_density: jumping ? 0 : 1.2,
          heading: (t * 8) % 360,
        },
      },
      power: {
        powerplants: ship.power,
        engines: ship.power && ship.engines,
        weapons: ship.power && ship.weapons,
        coolers: ship.power,
        life_support: ship.power,
        gravity_generators: ship.power,
        sensors: ship.power,
        shield_generators: ship.power && ship.shields,
        shield_emitters: ship.power && ship.shields,
      },
      shields: { level: ship.shields ? avg(faces) : 0, faces: ship.shields ? faces : [0, 0, 0, 0] },
      health: hull,
      master_mode: { mode: ship.nav ? 'VEHICLE_MASTER_MODE_NAVIGATION' : 'VEHICLE_MASTER_MODE_SCM', spooled: true },
      quantum_travel: quantumOf(m),
    },
  }
}

const LEVSKI: Obj = {
  hierarchy: [
    { id: 'Nyx', display_name: 'Nyx' },
    { id: 'Delamar', display_name: 'Delamar' },
    { id: 'Levski', display_name: 'Levski' },
  ],
  jurisdiction: { id: 'levski', display_name: 'People’s Alliance of Levski' },
  armistice_zone: true,
}

function crusaderLocation({ phase, flying, jumping }: Moment): Obj {
  return {
    hierarchy: [
      { id: 'StantonSolarSystem', display_name: 'Stanton System' },
      { id: 'Stanton2', display_name: 'Crusader' },
      ...(jumping || phase < 35 ? [] : [{ id: 'Stanton2b', display_name: 'Daymar' }]),
    ],
    jurisdiction: { id: 'crusader', display_name: 'Crusader Industries' },
    ...(flying ? {} : { armistice_zone: true }),
  }
}

function actorOf(m: Moment, opts?: DemoOpts): Obj {
  const { t, phase, isFoot, jumping } = m
  const life = phase >= 84 ? 100 - shots(phase, 84, 86, 12) + Math.max(0, phase - 87) * 8 : 100
  return {
    vitals: {
      health: { current: life, max: 100 },
      oxygen: { current: 1, max: 1 },
      hunger: { current: 73 - phase / 30, max: 100 },
      thirst: { current: 39.5 - phase / 20, max: 100 },
      body_temperature: { current: 36.5, max: 100 },
      heart_rate: 62 + 18 * Math.abs(Math.sin(t * 0.05)),
      gravity: jumping ? 0 : 1,
      pressure: 1,
    },
    state: {
      locomotion: isFoot ? 'ACTOR_LOCOMOTION_STATE_ON_FOOT' : 'ACTOR_LOCOMOTION_STATE_SEATED',
      crew_role: isFoot ? 'ACTOR_CREW_ROLE_NONE' : 'ACTOR_CREW_ROLE_PILOT',
      ...(isFoot ? {} : { seat_name: 'AEGS_Avenger_Titan_SCItem_Seat_877343717560' }),
      uec_balance: 1254300,
      operator_mode: jumping ? 'ACTOR_OPERATOR_MODE_QUANTUM_NAVIGATION' : `ACTOR_OPERATOR_MODE_${ship.mode.toUpperCase()}`,
      location: opts?.loc === 'levski' ? LEVSKI : crusaderLocation(m),
      tracked_contract: {
        revision: 3,
        details: {
          contract_id: 'c-1',
          title: 'Covalex Shipping: Local Delivery',
          giver_name: 'Covalex',
          current_objective: { text: 'Deliver the package to Shubin SMO-10' },
          objectives_completed: 1,
          objectives_total: 3,
          ends_at_unix_ms: started + 40 * 60_000,
        },
      },
      player_name: 'Citizen',
    },
    environment: {
      external_temperature: jumping ? -270 : 21,
      ...(jumping ? {} : { breathable_atmosphere: true }),
      ...(phase > 20 && phase < 34 ? { ambient_radiation_rate: 0.2 } : {}),
    },
  }
}

function weaponsOf({ phase }: Moment): Obj {
  return {
    settings: {
      gimbals_locked: ship.gimbals,
      precision_lines: true,
      use_lag_pips: ship.lagPips,
      staggered_fire: ship.staggered,
      fallback_convergence_distance: true,
    },
    preset_index: 0,
    preset_name: 'Group 1',
    weapons: [
      { name: 'KLWE_LaserRepeater_S2_1', is_powered: ship.weapons, ready_to_fire: ship.weapons, contained_in_preset: true },
      { name: 'KLWE_LaserRepeater_S2_2', is_powered: ship.weapons, ready_to_fire: ship.weapons, contained_in_preset: true },
      { name: 'KLWE_LaserRepeater_S2_3', is_powered: ship.weapons, ready_to_fire: ship.weapons, contained_in_preset: true },
      { name: 'BEHR_BallisticGatling_S3_1', is_powered: ship.weapons, ready_to_fire: ship.weapons && phase % 30 > 4, contained_in_preset: false },
      { name: 'BEHR_LaserCannon_S3_1', is_powered: ship.weapons, contained_in_preset: false },
    ],
    countermeasures: [
      { type: 'COUNTERMEASURE_TYPE_DECOY', amount: 48 },
      { type: 'COUNTERMEASURE_TYPE_NOISE', amount: 5 },
    ],
  }
}

function gameOf({ t }: Moment): Obj {
  return {
    state: 'GAME_STATE_IN_GAME',
    game_mode: 'SC_Default',
    debug: {
      fps: 58 + 6 * Math.sin(t * 0.5),
      frame_time_ms: 17.1,
      main_thread_ms: 12.4,
      render_thread_ms: 9.8,
      gpu_ms: 14.2,
      vram: { used_mb: 9120, budget_mb: 12288 },
      network: { ping_ms: 38, bits_per_second_in: 420000, bits_per_second_out: 64000 },
      server: { fps: 22, min_frame_time_ms: 30, max_frame_time_ms: 61, hitch_count: 2 },
      shard_name: 'EUW1-LIVE-012',
      universe_time_unix_ms: Date.UTC(2956, 3, 12, 14, 20) + (Date.now() - started) * 6,
    },
  }
}

function forceFeedbackOf({ t, phase }: Moment): Obj {
  return {
    angular: {
      x: { resistance: 0.35 + 0.2 * Math.abs(Math.sin(t * 0.4)), damping: 0.2 },
      y: { resistance: 0.3, damping: 0.2 },
      z: { resistance: 0.1, damping: 0.05 },
    },
    linear: { x: { resistance: 0.05 }, z: { resistance: 0.12, damping: 0.08 } },
    gunfire: phase > 60 && phase < 64 ? 0.8 : 0,
    stick_shaker: Math.max(0, Math.sin(t * 0.7)) > 0.95 ? 0.6 : 0,
  }
}

export function demoFrame(seq: number, t: number, opts?: DemoOpts): Obj {
  const m = momentOf(t, opts)
  const f: Obj = { header: { sequence: seq, game_time_unix_ms: Date.now() } }
  if (!m.isFoot) f.vehicle = vehicleOf(m)
  f.actor = actorOf(m, opts)
  if (!m.isFoot && seq % 5 === 0) f.weapons = weaponsOf(m)
  if (seq % 10 === 0) f.game = gameOf(m)
  if (m.flying) f.force_feedback = forceFeedbackOf(m)
  if (!m.isFoot && seq === 0) f.events = { events: [{ type: 'GAME_EVENT_TYPE_ACTOR_ENTER_SEAT' }] }
  return f
}

export const DEMO_SCHEMA = {
  source: 'demo',
  build: 'preview',
  sections: ['header', 'vehicle', 'weapons', 'events', 'actor', 'force_feedback', 'turret', 'game'],
}
