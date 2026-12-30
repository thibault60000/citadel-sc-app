import { isStale, list, num, num0, obj, str, type Section, type TelemetryState } from './telemetry-state'
import {
  ANNUNCIATORS,
  FLIGHT_ASSISTS,
  POWER_SYSTEMS,
  WEAPON_SETTINGS,
  type AnnunciatorId,
  type Axis,
  type Block,
  type Deploy,
  type FlightAssist,
  type GameView,
  type Gauge,
  type Light,
  type PlayerView,
  type PowerSystem,
  type ShipView,
  type TelemetryView,
  type WeaponSetting,
  type WeaponsView,
} from './telemetry-view'

const FLT_MAX = 3.4e38

const tail = (x: unknown, prefix: string): string | null => {
  const s = str(x)
  if (!s) return null
  return (s.startsWith(prefix) ? s.slice(prefix.length) : s).toLowerCase()
}

const deploy = (x: unknown): Deploy => {
  if (x === undefined) return 'none'
  const t = tail(x, 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_')
  return t === 'deployed' || t === 'retracted' || t === 'deploying' || t === 'retracting' ? t : 'unknown'
}

const LIGHT: Record<string, Light> = {
  nominal: 'nominal',
  off: 'off',
  minor_on: 'minor',
  minor_flashing: 'minor-flash',
  major_on: 'major',
  major_flashing: 'major-flash',
}

const gauge = (x: unknown): Gauge | null => {
  const g = obj(x)
  if (!g) return null
  const current = num0(g.current)
  const max = num0(g.max)
  return { current, max, ratio: max > 0 ? Math.max(0, Math.min(1, current / max)) : null }
}

const axes = (x: unknown) => {
  const o = obj(x) ?? {}
  const one = (k: string): Axis => ({ resistance: num0(obj(o[k])?.resistance), damping: num0(obj(o[k])?.damping) })
  return { x: one('x'), y: one('y'), z: one('z') }
}

const block = (s: Section, now: number): Block => ({ at: s.at, stale: isStale(s, now) })

function shipView(s: Section, now: number): ShipView {
  const st = obj(s.value.state) ?? {}
  const flight = obj(st.flight)
  const fstate = obj(flight?.state) ?? {}
  const settings = obj(flight?.settings)
  const ins = obj(flight?.instruments)
  const power = obj(st.power)
  const ann = obj(st.annunciators)
  const shields = obj(st.shields)
  const mm = obj(st.master_mode)
  const qt = obj(st.quantum_travel)
  const doors = obj(st.doors)
  const boost = obj(ins?.boost) ?? {}
  const altitude = num(ins?.altitude)
  return {
    ...block(s, now),
    name: str(st.name) ?? null,
    className: str(st.class_name) ?? null,
    manufacturer: str(st.manufacturer) ?? null,
    type: tail(st.type, 'VEHICLE_TYPE_'),
    lights: st.lights_enabled === true,
    landed: fstate.is_landed === true,
    gear: deploy(fstate.gear),
    vtol: deploy(fstate.vtol),
    transform: deploy(fstate.transformation),
    masterMode: tail(mm?.mode, 'VEHICLE_MASTER_MODE_'),
    spooled: mm?.spooled === true,
    power: power ? (Object.fromEntries(POWER_SYSTEMS.map((k) => [k, power[k] === true])) as Record<PowerSystem, boolean>) : null,
    annunciators: ann
      ? (Object.fromEntries(
          ANNUNCIATORS.map((k) => [k, ann[k] === undefined ? 'unknown' : (LIGHT[tail(ann[k], 'ANNUNCIATOR_STATE_') ?? ''] ?? 'unknown')]),
        ) as Record<AnnunciatorId, Light>)
      : null,
    assists: settings
      ? (Object.fromEntries(
          FLIGHT_ASSISTS.map((k) => {
            const a = obj(settings[k])
            // The cruise mode is sent as {} when off.
            if (k === 'ifcs_cruise_mode') return [k, a ? a.active === true : null]
            return [k, a && a.enabled === true ? a.active === true : null]
          }),
        ) as Record<FlightAssist, boolean | null>)
      : null,
    nightVision: settings?.flight_light_amplification === true,
    hud: settings
      ? {
          advancedScm: settings.advanced_hud_enabled_scm === true,
          advancedNav: settings.advanced_hud_enabled_nav === true,
          labels: settings.advanced_hud_labels === true,
          coursePrediction: settings.course_prediction === true,
          spacebrakeBoost: settings.ifcs_spacebreak_enables_boost === true,
          gsafeOffByBoost: settings.ifcs_g_safe_disabled_by_boost === true,
        }
      : null,
    instruments: ins
      ? {
          speed: num0(ins.speed),
          hydrogen: num(ins.hydrogen_fuel) ?? null,
          quantum: num(ins.quantum_fuel) ?? null,
          g: gauge(ins.g_meter),
          boost: { engaged: boost.engaged === true, output: num0(boost.output), reserves: num0(boost.reserves), critical: boost.critical === true },
          altitude: altitude === undefined || altitude >= FLT_MAX ? null : altitude,
          radarAltitude: num0(ins.radar_altitude),
          vsi: num0(ins.vertical_speed_indicator),
          density: num0(ins.atmospheric_density),
          heading: num0(ins.heading),
        }
      : null,
    shields: shields ? { level: num0(shields.level), faces: list(shields.faces).map(num0) } : null,
    doors: doors
      ? {
          open: (() => {
            const o = tail(doors.open_state, 'DOOR_OPEN_STATE_')
            return o === 'opened' ? true : o === 'closed' ? false : null
          })(),
          locked: (() => {
            const l = tail(doors.lock_state, 'DOOR_LOCK_STATE_')
            return l === 'locked' ? true : l === 'unlocked' ? false : null
          })(),
        }
      : null,
    hull: num(st.health) ?? null,
    quantum: qt
      ? {
          state: tail(qt.state, 'QUANTUM_TRAVEL_STATE_') ?? 'unspecified',
          spool: num0(qt.spool_ratio),
          calibration: num0(qt.calibration_ratio),
          destination: str(obj(qt.destination)?.display_name) ?? str(obj(qt.destination)?.id) ?? null,
          eta: num(qt.eta_seconds) ?? null,
          distance: num(qt.remaining_distance_m) ?? null,
        }
      : null,
  }
}

function playerView(s: Section, now: number): PlayerView {
  const st = obj(s.value.state) ?? {}
  const vit = obj(s.value.vitals)
  const env = obj(s.value.environment)
  const loc = obj(st.location)
  const details = obj(obj(st.tracked_contract)?.details)
  const ends = num(details?.ends_at_unix_ms) ?? (typeof details?.ends_at_unix_ms === 'string' ? Number(details.ends_at_unix_ms) : undefined)
  const balance = num(st.uec_balance) ?? (typeof st.uec_balance === 'string' ? Number(st.uec_balance) : undefined)
  return {
    ...block(s, now),
    name: str(st.player_name) ?? null,
    locomotion: tail(st.locomotion, 'ACTOR_LOCOMOTION_STATE_'),
    role: tail(st.crew_role, 'ACTOR_CREW_ROLE_'),
    seat: str(st.seat_name) ?? null,
    mode: tail(st.operator_mode, 'ACTOR_OPERATOR_MODE_'),
    balance: balance !== undefined && Number.isFinite(balance) ? balance : null,
    crimeStat: num0(st.crime_stat),
    location: loc
      ? {
          path: list(loc.hierarchy)
            .map((h) => str(obj(h)?.display_name) ?? str(obj(h)?.id))
            .filter((x): x is string => !!x),
          jurisdiction: str(obj(loc.jurisdiction)?.display_name) ?? null,
          armistice: loc.armistice_zone === true,
        }
      : null,
    contract: details
      ? {
          title: str(details.title) ?? '',
          giver: str(details.giver_name) ?? null,
          objective: str(obj(details.current_objective)?.text) ?? null,
          done: num0(details.objectives_completed),
          total: num0(details.objectives_total),
          endsAt: ends !== undefined && Number.isFinite(ends) ? ends : null,
        }
      : null,
    vitals: vit
      ? {
          health: gauge(vit.health),
          oxygen: gauge(vit.oxygen),
          hunger: gauge(vit.hunger),
          thirst: gauge(vit.thirst),
          bodyTemp: gauge(vit.body_temperature),
          heartRate: num0(vit.heart_rate),
          gravity: num0(vit.gravity),
          pressure: num0(vit.pressure),
          intoxication: num0(vit.intoxication_level),
        }
      : null,
    env: env
      ? { temperature: num0(env.external_temperature), radiation: num0(env.ambient_radiation_rate), breathable: env.breathable_atmosphere === true }
      : null,
  }
}

function weaponsView(s: Section, now: number): WeaponsView {
  const v = s.value
  return {
    ...block(s, now),
    preset: { index: num0(v.preset_index), name: str(v.preset_name) ?? null },
    weapons: list(v.weapons).map((w) => {
      const o = obj(w) ?? {}
      return { name: str(o.name) ?? '?', powered: o.is_powered === true, ready: o.ready_to_fire === true, inPreset: o.contained_in_preset === true }
    }),
    countermeasures: list(v.countermeasures).map((c) => {
      const o = obj(c) ?? {}
      return { type: tail(o.type, 'COUNTERMEASURE_TYPE_') ?? 'unspecified', amount: num0(o.amount) }
    }),
    gimbalsLocked: obj(v.settings)?.gimbals_locked === true,
    settings: Object.fromEntries(WEAPON_SETTINGS.map((k) => [k, obj(v.settings)?.[k] === true])) as Record<WeaponSetting, boolean>,
  }
}

function gameView(s: Section, now: number): GameView {
  const v = s.value
  const d = obj(v.debug)
  const net = obj(d?.network)
  const srv = obj(d?.server)
  const vram = obj(d?.vram)
  return {
    ...block(s, now),
    state: tail(v.state, 'GAME_STATE_'),
    menuOpen: v.menu_open === true,
    mode: str(v.game_mode) ?? null,
    universeTime: (() => {
      const u = d?.universe_time_unix_ms
      const n = typeof u === 'string' ? Number(u) : num(u)
      return n && Number.isFinite(n) ? n : null
    })(),
    perf: d
      ? {
          fps: num0(d.fps),
          frameMs: num0(d.frame_time_ms),
          mainMs: num0(d.main_thread_ms),
          renderMs: num0(d.render_thread_ms),
          gpuMs: num(d.gpu_ms) ?? null,
          vram: vram ? { used: num0(vram.used_mb), budget: num0(vram.budget_mb) } : null,
          ping: net ? num0(net.ping_ms) : null,
          loss: net ? num0(net.packet_loss_percent) : null,
          inBps: net ? num0(net.bits_per_second_in) : null,
          outBps: net ? num0(net.bits_per_second_out) : null,
          serverFps: srv ? num0(srv.fps) : null,
          serverFrameMs: srv ? [num0(srv.min_frame_time_ms), num0(srv.max_frame_time_ms)] : null,
          hitches: srv ? num0(srv.hitch_count) : null,
          shard: str(d.shard_name) ?? str(d.shard_id) ?? null,
        }
      : null,
  }
}

const GROUND_TYPE_RE = /ground|gravlev|wheeled|rover|tank|bike|buggy|mech/i
const GROUND_CLASS_RE =
  /^(tmbl_(cyclone|nova|storm|ranger)|rsi_(ursa|lynx)|grin_(roc|stv|ptv|mtc)|drak_(mule|dragonfly)|argo_(atls|csv)|anvl_(ballista|centurion|spartan|atlas)|orig_(x1|g12)|(xian|xnaa)_nox|cnou_hoverquad|mrai_pulse|gama_pulse)/i

export function isGroundVehicle(ship: ShipView | null): boolean {
  if (!ship) return false
  if (ship.type && GROUND_TYPE_RE.test(ship.type)) return true
  if (ship.className && GROUND_CLASS_RE.test(ship.className)) return true
  return false
}

export function view(state: TelemetryState, now: number): TelemetryView {
  const s = state.sections
  const ship = s.vehicle ? shipView(s.vehicle, now) : null
  const player = s.actor ? playerView(s.actor, now) : null
  const ff = s.force_feedback
  const aboard = !!ship && !ship.stale && !!ship.className && (!player || player.stale || player.locomotion === 'seated')
  return {
    ship,
    player,
    weapons: s.weapons ? weaponsView(s.weapons, now) : null,
    game: s.game ? gameView(s.game, now) : null,
    turret: s.turret ? { ...block(s.turret, now), nightVision: s.turret.value.light_amplification === true } : null,
    feedback: ff
      ? {
          ...block(ff, now),
          gunfire: num0(ff.value.gunfire),
          stickShaker: num0(ff.value.stick_shaker),
          angular: axes(ff.value.angular),
          linear: axes(ff.value.linear),
        }
      : null,
    events: state.events,
    aboard,
    ground: aboard && isGroundVehicle(ship),
  }
}

export const shipModel = (className: string) => className.replace(/^[A-Z]{3,5}_/, '').replace(/_/g, ' ')

export const withoutId = (name: string) => name.replace(/_\d{6,}$/, '')

export function scaleFor(x: number, steps = [100, 250, 500, 1000, 2000, 5000, 10000, 50000, 100000, 300000]): number {
  const a = Math.abs(x)
  return steps.find((s) => a <= s) ?? steps[steps.length - 1]
}
