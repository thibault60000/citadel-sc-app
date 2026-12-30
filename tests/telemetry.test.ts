import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  actionFor,
  answerOf,
  BLOCKED_ACTIONS,
  conditions,
  emptyState,
  isGroundVehicle,
  isStale,
  merge,
  moments,
  scaleFor,
  SENSITIVE_ACTIONS,
  SHIP_FUNCTIONS,
  shipModel,
  STALE_MS,
  view,
  visibleActions,
  withoutId,
  type Obj,
} from '../core/lib/telemetry'

// A frame as the game sent it (5.0 PTU build 13260598, a Prospector landed, pilot seated, 2026-11-21), cut down:
// proto3 defaults are not sent (engines off: no `engines` key; lights off: no `lights_enabled`)
const prospector = (): Obj => ({
  vehicle: {
    state: {
      name: 'MISC_Prospector_877602860529',
      class_name: 'MISC_Prospector',
      type: 'VEHICLE_TYPE_SPACESHIP',
      annunciators: {
        pwr: 'ANNUNCIATOR_STATE_NOMINAL',
        shld: 'ANNUNCIATOR_STATE_MINOR_ON',
        qdrv: 'ANNUNCIATOR_STATE_OFF',
        misl: 'ANNUNCIATOR_STATE_MAJOR_FLASHING',
      },
      flight: {
        state: { is_landed: true, gear: 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED', vtol: 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED' },
        settings: { ifcs_coupled: { enabled: true, active: true }, ifcs_g_safe: { enabled: true }, ifcs_cruise_mode: {} },
        instruments: { speed: 6.3e-7, g_meter: { max: 1.0003 }, boost: { reserves: 1 }, altitude: 3.4028235e38, radar_altitude: 4.43, heading: 0.001 },
      },
      power: { powerplants: true, weapons: true, shield_generators: true },
      shields: { level: 1, faces: [1] },
      health: 1,
      master_mode: { mode: 'VEHICLE_MASTER_MODE_SCM', spooled: true },
    },
  },
  actor: {
    vitals: { health: { current: 100, max: 100 }, oxygen: { current: 1, max: 1 }, hunger: { current: 73.05, max: 100 }, heart_rate: 60.8 },
    state: { locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED', crew_role: 'ACTOR_CREW_ROLE_PILOT', seat_name: 'MISC_Prospector_SCItem_Seat_877602860569' },
    environment: { external_temperature: 20.99, breathable_atmosphere: true },
  },
})

test('a section present replaces the last one whole, an absent one keeps its last value', () => {
  let s = merge(emptyState(), [{ at: 1000, frame: prospector() }])
  const lit = prospector()
  ;((lit.vehicle as Obj).state as Obj).lights_enabled = true
  s = merge(s, [{ at: 1100, frame: { vehicle: lit.vehicle } }])
  assert.equal(view(s, 1200).ship?.lights, true)
  // The actor kept from the first frame
  assert.equal(view(s, 1200).player?.locomotion, 'seated')
  // Lights off: the key is no longer sent, the section is whole: off, not "kept on"
  s = merge(s, [{ at: 1300, frame: { vehicle: prospector().vehicle } }])
  assert.equal(view(s, 1400).ship?.lights, false)
  assert.equal(s.frames, 3)
})

test('a section not refreshed for 3 s is stale, and the ship is no longer driven', () => {
  const s = merge(emptyState(), [{ at: 0, frame: prospector() }])
  assert.equal(isStale(s.sections.vehicle, STALE_MS - 1), false)
  assert.equal(isStale(s.sections.vehicle, STALE_MS + 1), true)
  assert.equal(view(s, 100).aboard, true)
  assert.equal(view(s, STALE_MS + 1).aboard, false)
  assert.equal(view(s, STALE_MS + 1).ship?.stale, true)
})

test('reads the ship: proto3 defaults, FLT_MAX altitude, lights, power, flight assists', () => {
  const v = view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10)
  const ship = v.ship!
  assert.equal(ship.className, 'MISC_Prospector')
  assert.equal(ship.type, 'spaceship')
  assert.equal(ship.landed, true)
  assert.equal(ship.gear, 'deployed')
  // No transformation sent: the ship has none
  assert.equal(ship.transform, 'none')
  assert.equal(ship.masterMode, 'scm')
  assert.equal(ship.instruments?.altitude, null)
  assert.equal(ship.instruments?.radarAltitude, 4.43)
  assert.equal(ship.power?.powerplants, true)
  assert.equal(ship.power?.engines, false)
  assert.equal(ship.annunciators?.shld, 'minor')
  assert.equal(ship.annunciators?.misl, 'major-flash')
  // Not in this frame: unknown, not "off"
  assert.equal(ship.annunciators?.hit, 'unknown')
  assert.equal(ship.assists?.ifcs_coupled, true)
  assert.equal(ship.assists?.ifcs_g_safe, false)
  assert.equal(ship.assists?.ifcs_cruise_mode, false)
  // An assist the ship does not send
  assert.equal(ship.assists?.ifcs_esp, null)
  assert.equal(ship.instruments?.g?.max, 1.0003)
  assert.equal(ship.instruments?.g?.current, 0)
  assert.equal(ship.hull, 1)
})

test('reads the character: gauges as ratios, environment, seat', () => {
  const p = view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10).player!
  assert.equal(p.vitals?.health?.ratio, 1)
  assert.ok(Math.abs((p.vitals?.hunger?.ratio ?? 0) - 0.7305) < 1e-9)
  assert.equal(p.vitals?.thirst, null)
  assert.equal(p.role, 'pilot')
  assert.equal(p.env?.breathable, true)
  assert.equal(p.crimeStat, 0)
  assert.equal(p.location, null)
  assert.equal(withoutId(p.seat!), 'MISC_Prospector_SCItem_Seat')
})

test('the fields of build 13273298: location, tracked contract, quantum travel, performance', () => {
  const frame: Obj = {
    actor: {
      state: {
        locomotion: 'ACTOR_LOCOMOTION_STATE_ON_FOOT',
        uec_balance: '1254300',
        crime_stat: 2,
        location: {
          hierarchy: [{ id: 'Stanton' }, { id: 'Stanton2', display_name: 'Crusader' }],
          jurisdiction: { display_name: 'Crusader Industries' },
          armistice_zone: true,
        },
        tracked_contract: {
          revision: 1,
          details: { title: 'Local Delivery', objectives_completed: 1, objectives_total: 3, current_objective: { text: 'Go' } },
        },
      },
    },
    vehicle: {
      state: {
        class_name: 'AEGS_Avenger_Titan',
        quantum_travel: { state: 'QUANTUM_TRAVEL_STATE_TRAVELING', eta_seconds: 12, destination: { id: 'Stanton2b', display_name: 'Daymar' } },
      },
    },
    game: { state: 'GAME_STATE_IN_GAME', debug: { fps: 58, network: { ping_ms: 38 }, shard_name: 'EUW1' } },
    header: { sequence: '7' },
  }
  const v = view(merge(emptyState(), [{ at: 0, frame }]), 10)
  assert.deepEqual(v.player?.location, { path: ['Stanton', 'Crusader'], jurisdiction: 'Crusader Industries', armistice: true })
  assert.equal(v.player?.balance, 1254300)
  assert.equal(v.player?.crimeStat, 2)
  assert.deepEqual(v.player?.contract, { title: 'Local Delivery', giver: null, objective: 'Go', done: 1, total: 3, endsAt: null })
  assert.equal(v.ship?.quantum?.state, 'traveling')
  assert.equal(v.ship?.quantum?.destination, 'Daymar')
  assert.equal(v.game?.perf?.ping, 38)
  assert.equal(v.game?.perf?.loss, 0)
  assert.equal(v.game?.perf?.serverFps, null)
  // On foot: the ship's functions are not read
  assert.equal(v.aboard, false)
  assert.equal(shipModel('AEGS_Avenger_Titan'), 'Avenger Titan')
})

test('the HUD and weapon settings, the force feedback, the universe clock and the server frame times', () => {
  const frame: Obj = {
    vehicle: { state: { class_name: 'AEGS_Avenger_Titan', flight: { settings: { advanced_hud_enabled_scm: true, course_prediction: true } } } },
    weapons: { settings: { gimbals_locked: true, staggered_fire: true } },
    force_feedback: { angular: { x: { resistance: 0.4, damping: 0.2 } }, gunfire: 0.7, stick_shaker: 0.1 },
    game: { debug: { universe_time_unix_ms: '32517000000000', server: { fps: 22, min_frame_time_ms: 30, max_frame_time_ms: 61 } } },
  }
  const v = view(merge(emptyState(), [{ at: 0, frame }]), 10)
  assert.deepEqual(v.ship?.hud, {
    advancedScm: true,
    advancedNav: false,
    labels: false,
    coursePrediction: true,
    spacebrakeBoost: false,
    gsafeOffByBoost: false,
  })
  assert.equal(v.weapons?.settings.staggered_fire, true)
  assert.equal(v.weapons?.settings.use_lag_pips, false)
  assert.deepEqual(v.feedback?.angular.x, { resistance: 0.4, damping: 0.2 })
  assert.deepEqual(v.feedback?.linear.z, { resistance: 0, damping: 0 })
  assert.equal(v.feedback?.gunfire, 0.7)
  assert.equal(v.game?.universeTime, 32517000000000)
  assert.deepEqual(v.game?.perf?.serverFrameMs, [30, 61])
})

test('counts the frames the header numbers say were lost, and keeps the game events', () => {
  let s = merge(emptyState(), [
    { at: 0, frame: { header: { sequence: 1 } } },
    { at: 1, frame: { header: { sequence: 2 }, events: { events: [{ type: 'GAME_EVENT_TYPE_ACTOR_ENTER_SEAT' }] } } },
  ])
  s = merge(s, [{ at: 2, frame: { header: { sequence: 6 } } }])
  assert.equal(s.lost, 3)
  assert.deepEqual(s.events, [{ type: 'GAME_EVENT_TYPE_ACTOR_ENTER_SEAT', at: 1 }])
  assert.equal(s.paths['header.sequence'], 3)
  // An empty batch changes nothing
  assert.equal(merge(s, []), s)
})

test('tells the moments: take-off, quantum jump, health at zero, then back', () => {
  const a = view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10)
  const flying = prospector()
  const st = (flying.vehicle as Obj).state as Obj
  ;((st.flight as Obj).state as Obj).is_landed = false
  st.quantum_travel = { state: 'QUANTUM_TRAVEL_STATE_TRAVELING' }
  ;((flying.actor as Obj).vitals as Obj).health = { current: 0, max: 100 }
  const b = view(merge(emptyState(), [{ at: 100, frame: flying }]), 110)
  assert.deepEqual(moments(a, b).sort(), ['health-zero', 'quantum-start', 'took-off'])
  assert.deepEqual(moments(b, a).sort(), ['landed', 'quantum-end', 'respawned'])
  assert.deepEqual(moments(null, a), [])
})

test('drives a function with its explicit action, a toggle only on a known state', () => {
  const lights = SHIP_FUNCTIONS.find((f) => f.id === 'lights')!
  const all = new Set(['v_lights_on', 'v_lights_off', 'v_lights'])
  assert.equal(actionFor(lights, true, false, all), 'v_lights_on')
  assert.equal(actionFor(lights, true, true, all), null)
  const toggleOnly = new Set(['v_lights'])
  assert.equal(actionFor(lights, true, false, toggleOnly), 'v_lights')
  assert.equal(actionFor(lights, true, null, toggleOnly), null)
  const v = view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10)
  assert.equal(lights.read(v), false)
  assert.equal(SHIP_FUNCTIONS.find((f) => f.id === 'gear')!.read(v), true)
  assert.equal(SHIP_FUNCTIONS.find((f) => f.id === 'decoupled')!.read(v), false)
  assert.equal(SHIP_FUNCTIONS.find((f) => f.id === 'nav')!.read(v), false)
  assert.equal(SHIP_FUNCTIONS.find((f) => f.id === 'engines')!.read(v), false)
})

test('never shows the self-destruct, the sensitive actions only when allowed', () => {
  const actions = ['v_self_destruct', 'v_eject', 'v_lights_on', 'emote_wave', 'v_new_thing'].map((name) => ({
    name,
    category: name.startsWith('emote') ? 'player_emotes' : name === 'v_lights_on' ? 'lights_controller' : name === 'v_new_thing' ? 'brand_new' : 'seat_general',
    holdable: false,
  }))
  const names = (allowed: boolean) => visibleActions(actions, allowed).flatMap((g) => g.actions.map((a) => a.name))
  assert.deepEqual(names(false).sort(), ['emote_wave', 'v_lights_on', 'v_new_thing'])
  assert.ok(names(true).includes('v_eject'))
  assert.ok(!names(true).includes('v_self_destruct'))
  assert.deepEqual(
    visibleActions(actions, false).map((g) => g.group),
    ['lights', 'emotes', 'other'],
  )
})

test('the lists match the ones the app checks before sending (policy.rs)', () => {
  const rust = readFileSync(new URL('../src-tauri/telemetry/src/policy.rs', import.meta.url), 'utf8')
  const listOf = (name: string) =>
    [...(new RegExp(`pub const ${name}: &\\[&str\\] = &\\[([^\\]]*)\\]`).exec(rust)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort()
  assert.deepEqual(listOf('BLOCKED'), [...BLOCKED_ACTIONS].sort())
  assert.deepEqual(listOf('SENSITIVE'), [...SENSITIVE_ACTIONS].sort())
})

test('words the answers of the game and of the app', () => {
  assert.equal(answerOf('TRIGGER_GAME_ACTION_STATUS_OK'), 'ok')
  assert.equal(answerOf('TRIGGER_GAME_ACTION_STATUS_MAP_INACTIVE'), 'refused')
  assert.equal(answerOf('UNIMPLEMENTED'), 'unsupported')
  assert.equal(answerOf('NOT_CONNECTED'), 'offline')
  assert.equal(answerOf('SENSITIVE_DISABLED'), 'blocked')
  assert.equal(answerOf('STATUS_42'), 'failed')
})

test('a function the game has only a toggle for goes on a known state, the doors when the game sends them', () => {
  const esp = SHIP_FUNCTIONS.find((f) => f.id === 'esp')!
  const toggle = new Set(['v_ifcs_toggle_esp'])
  assert.equal(actionFor(esp, false, true, toggle), 'v_ifcs_toggle_esp')
  assert.equal(actionFor(esp, false, null, toggle), null)
  const hud = SHIP_FUNCTIONS.find((f) => f.id === 'hud')!
  const frame = prospector()
  const st = (frame.vehicle as Obj).state as Obj
  ;((st.flight as Obj).settings as Obj).advanced_hud_enabled_scm = true
  st.doors = { open_state: 'DOOR_OPEN_STATE_CLOSED', lock_state: 'DOOR_LOCK_STATE_LOCKED' }
  const v = view(merge(emptyState(), [{ at: 0, frame }]), 10)
  assert.equal(hud.read(v), true)
  assert.deepEqual(v.ship!.doors, { open: false, locked: true })
  assert.equal(view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10).ship!.doors, null)
})

test('tells the character what to watch: thirst, radiation, CrimeStat, most urgent first', () => {
  const frame = prospector()
  const actor = frame.actor as Obj
  ;(actor.vitals as Obj).thirst = { current: 8, max: 100 }
  actor.environment = { external_temperature: -80, ambient_radiation_rate: 0.2 }
  ;(actor.state as Obj).crime_stat = 2
  const c = conditions(view(merge(emptyState(), [{ at: 0, frame }]), 10).player)
  assert.deepEqual(
    c.map((x) => [x.id, x.level]),
    [
      ['thirst', 'alert'],
      ['cold', 'alert'],
      ['crimestat', 'alert'],
      ['radiation', 'warn'],
      ['unbreathable', 'info'],
    ],
  )
  assert.deepEqual(conditions(view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10).player), [])
  assert.equal(scaleFor(209), 250)
  assert.equal(scaleFor(0), 100)
  assert.equal(scaleFor(1e9), 300000)
})

test('detects ground vehicles separately from spaceships', () => {
  const shipV = view(merge(emptyState(), [{ at: 0, frame: prospector() }]), 10)
  assert.equal(shipV.aboard, true)
  assert.equal(shipV.ground, false)
  assert.equal(isGroundVehicle(shipV.ship), false)

  for (const [cls, type] of [
    ['TMBL_Cyclone', 'VEHICLE_TYPE_GROUND'],
    ['RSI_Ursa_Medivac', 'VEHICLE_TYPE_SPACESHIP'],
    ['GRIN_ROC', 'VEHICLE_TYPE_UNKNOWN'],
    ['DRAK_Dragonfly', 'VEHICLE_TYPE_GRAVLEV'],
    ['TMBL_Nova', 'VEHICLE_TYPE_SPACESHIP'],
    ['ARGO_ATLS_GEO', 'VEHICLE_TYPE_GROUND'],
  ] as const) {
    const f = prospector()
    const st = (f.vehicle as Obj).state as Obj
    st.class_name = cls
    st.name = `${cls}_123456`
    st.type = type
    const gv = view(merge(emptyState(), [{ at: 0, frame: f }]), 10)
    assert.equal(gv.aboard, true, cls)
    assert.equal(gv.ground, true, cls)
    assert.equal(isGroundVehicle(gv.ship), true, cls)
  }
})

test('resolves Levski on Delamar as both body and POI', async () => {
  const { resolveLocation } = await import('../core/lib/mapdata')
  const r1 = resolveLocation(['Nyx', 'Delamar', 'Levski'])
  assert.equal(r1.sys, 'nyx')
  assert.equal(r1.body?.id, 'delamar')
  assert.equal(r1.poi?.id, 'levski')
  const r2 = resolveLocation(['Levsky'])
  assert.equal(r2.body?.id, 'delamar')
  assert.equal(r2.poi?.id, 'levski')
})
