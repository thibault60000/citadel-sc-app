import { BODY_PARTS, demoParty, type Party } from '@core/lib/party'
import type { DesktopBlueprint, DesktopMission, DesktopPlace, DesktopShip } from '@core/lib/pack'
import { demoSession, type SessionState } from '@core/lib/session'
import type { TelemetryView } from '@core/lib/telemetry'

export const NONE: TelemetryView = {
  ship: null,
  player: null,
  weapons: null,
  game: null,
  turret: null,
  feedback: null,
  events: [],
  aboard: false,
  ground: false,
}
const block = { at: Date.now(), stale: false }
const gauge = (ratio: number) => ({ current: ratio * 100, max: 100, ratio })
export const LONG = 'Hurston Dynamics Lagrange Point Gamma Orbital Refinery Station'

// Extreme values: top figures, long names, full lists, every light on.
export const maxView = (health: number): TelemetryView => ({
  aboard: true,
  ground: false,
  events: [],
  turret: null,
  feedback: null,
  ship: {
    ...block,
    name: LONG,
    className: 'AEGS_Idris_Long_Variant_Name',
    manufacturer: LONG,
    type: 'spaceship',
    lights: true,
    landed: false,
    gear: 'deployed',
    vtol: 'deployed',
    transform: 'none',
    masterMode: 'navigation',
    spooled: true,
    power: {
      powerplants: true,
      engines: false,
      shield_generators: true,
      shield_emitters: false,
      weapons: true,
      coolers: false,
      sensors: true,
      life_support: false,
      gravity_generators: true,
    },
    annunciators: {
      pwr: 'major-flash',
      thr: 'major',
      shld: 'minor-flash',
      wpn: 'minor',
      cool: 'nominal',
      qdrv: 'off',
      radr: 'unknown',
      prox: 'major',
      hit: 'major-flash',
      misl: 'minor',
    },
    assists: null,
    nightVision: false,
    hud: null,
    instruments: {
      speed: -283456789,
      hydrogen: 0.03,
      quantum: 1,
      g: { current: -12.8, max: 18.4, ratio: null },
      boost: { engaged: true, output: 1, reserves: 0.05, critical: true },
      altitude: -9876543210,
      radarAltitude: 19999,
      vsi: -9999.9,
      density: 1,
      heading: 359.6,
    },
    shields: { level: 0.08, faces: [1, 0.07, 0.5, 0, 0.999, 0.33] },
    doors: null,
    hull: 0.12,
    quantum: { state: 'traveling', spool: 1, calibration: 1, destination: LONG, eta: 35999, distance: 98765432109876 },
  },
  player: {
    ...block,
    name: 'Long_Player_Handle_Of_The_Maximum_Length',
    locomotion: 'seated',
    role: 'pilot',
    seat: 'pilot',
    mode: 'mining',
    balance: 999999999,
    crimeStat: 5,
    location: { path: [LONG, LONG], jurisdiction: LONG, armistice: true },
    contract: { title: LONG, giver: LONG, objective: `${LONG} ${LONG}`, done: 888, total: 999, endsAt: Date.now() + 359999000 },
    vitals: {
      health: gauge(health),
      oxygen: gauge(0.12),
      hunger: gauge(0.02),
      thirst: gauge(1),
      bodyTemp: { current: 44.9, max: 45, ratio: null },
      heartRate: 212,
      gravity: 9.99,
      pressure: 99.99,
      intoxication: 0.98,
    },
    env: { temperature: -273, radiation: 9999.99, breathable: false },
  },
  weapons: {
    ...block,
    preset: { index: 11, name: LONG },
    weapons: Array.from({ length: 24 }, (_, i) => ({
      name: `KLWE_LaserRepeater_S${(i % 7) + 1}_${LONG.replace(/ /g, '_')}`,
      powered: i % 3 !== 0,
      ready: i % 2 === 0,
      inPreset: i < 8,
    })),
    countermeasures: [
      { type: 'decoy', amount: 99999 },
      { type: 'noise', amount: 0 },
    ],
    gimbalsLocked: true,
    settings: {
      gimbals_locked: true,
      staggered_fire: false,
      precision_lines: true,
      magnified_ui: false,
      fallback_convergence_distance: true,
      use_lag_pips: false,
      use_single_pips: true,
      use_fading_pips: false,
    },
  },
  game: {
    ...block,
    state: 'in_game',
    menuOpen: false,
    mode: 'pu',
    universeTime: Date.UTC(2956, 11, 31, 23, 59),
    perf: {
      fps: 9999,
      frameMs: 999,
      mainMs: 999,
      renderMs: 999,
      gpuMs: 999,
      vram: { used: 99999, budget: 99999 },
      ping: 99999,
      loss: 1,
      inBps: 1e9,
      outBps: 1e9,
      serverFps: 9999,
      serverFrameMs: [999, 999],
      hitches: 9999,
      shard: LONG,
    },
  },
})

const mate = (i: number) => ({ name: `Long_Player_Handle_Of_The_Maximum_Length_${i}`, ship: LONG, at: 0 })
const woundsFrom = (list: string): Party['wounds'] =>
  BODY_PARTS.flatMap((part) => {
    const tier = Number(
      list
        .split(',')
        .find((x) => x.startsWith(`${part}:`))
        ?.split(':')[1],
    )
    return tier ? [{ part, tier, at: 0 }] : []
  }).sort((a, b) => a.tier - b.tier)
export const maxParty = (invited: boolean, wounds: string | null): Party => ({
  ...demoParty(Date.now() - 1e8),
  near: 99,
  invitedBy: mate(9).name,
  invite: invited ? { from: mate(0).name, at: Date.now() } : null,
  seen: Array.from({ length: 8 }, (_, i) => mate(i)),
  wounds: wounds === null ? BODY_PARTS.map((part, i) => ({ part, tier: 1 + (i % 3), at: 0 })) : woundsFrom(wounds),
})

export const EXTRA_ACTIONS = ['mining', 'salvage', 'scan', 'vr', 'helmet'].flatMap((g) =>
  Array.from({ length: 14 }, (_, i) => ({
    name: `v_${g}_consumable_${i % 9}_${'very_long_action_name_'.repeat(2)}${i}`,
    category: 'seat_general',
    holdable: false,
  })),
)

// What the site knows about the tracked contract, the ship and the system, all invented.
export function labSite(title: string, max: boolean, cls = 'AEGS_Sample') {
  const name = (i: number) => (max ? `${LONG} ${i}` : `Sample Blueprint ${i}`)
  const blueprints: DesktopBlueprint[] = Array.from({ length: max ? 64 : 9 }, (_, i) => ({ slug: `s${i}`, name: name(i), shown: name(i), aliases: [] }))
  const ships = Array.from({ length: 4 }, (_, i) => (max ? `${LONG} ${i}` : `Sample Fighter ${i}`))
  const faction = max ? LONG : 'Sample Gang'
  const mission: DesktopMission = {
    id: 'm',
    key: 'm',
    title,
    en: title,
    type: 'Sample',
    tags: {} as DesktopMission['tags'],
    kind: 'combat' as DesktopMission['kind'],
    reward: [null, null],
    rep: null,
    blueprints: blueprints.map((b) => b.name),
    systems: ['Stanton'],
    difficulty: null,
    enemies: { min: 2, max: max ? 888 : 5, ships, faction },
    illegal: false,
    shareable: true,
    minutes: null,
    texts: [],
  }
  const ship: DesktopShip = {
    cls,
    slug: 'sample',
    name: max ? LONG : 'Sample Hauler',
    image: null,
    role: null,
    size: 3,
    cargo: max ? 696 : 96,
  }
  const places: DesktopPlace[] = ['Stanton', 'Hurston', 'Crusader', 'microTech', 'ArcCorp', LONG].map((place) => ({
    slug: place,
    name: place,
    system: 'Stanton',
    hostiles: Array.from({ length: max ? 5 : 2 }, (_, i) => ({ faction: `${faction} ${i}`, ships, contracts: 99 })),
    ores: Array.from({ length: 6 }, (_, i) => (max ? LONG : `Ore ${i}`)),
  }))
  return { missions: [mission], blueprints, ships: [ship], places }
}

export function maxSession(now: number): SessionState {
  const demo = demoSession(now)
  const big = { earned: 888_888_888, spent: 999_999_999, contracts: 888, kills: 888, deaths: 888, blueprints: 88, jumps: 888, lost: 88, failed: 88 }
  const entries = Array.from({ length: 60 }, (_, i) => ({
    at: now - i * 60_000,
    kind: i % 2 ? 'contract' : 'lost',
    text: LONG,
    amount: i % 3 ? -888_888_888 : 888_888_888,
  }))
  return {
    ...demo,
    current: { ...demo.current!, ...big, entries },
    past: Array.from({ length: 40 }, (_, i) => ({
      ...demo.past[i % demo.past.length],
      ...(i % 2 ? big : {}),
      started: now - (i + 1) * 3_600_000 * 5,
      ended: now - (i + 1) * 3_600_000 * 5 + 1e7,
    })),
  }
}
