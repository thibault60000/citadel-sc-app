import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arrivalCard, arrivalPrefs, arrivalSample, ArrivalWatch, findPlace, type ArrivalCue, type ArrivalSample, type Loc } from '../core/lib/arrival'
import { emptyState, merge } from '../core/lib/telemetry'
import type { DesktopBundle, DesktopPlace } from '../core/lib/pack'
import sample from '../src/sample/bundle.json'

const place = (slug: string, name: string, kind: DesktopPlace['kind'], more: Partial<DesktopPlace> = {}): DesktopPlace => ({
  slug,
  name,
  kind,
  system: 'Stanton',
  parent: null,
  ...more,
})
const PLACES: DesktopPlace[] = [
  place('stanton', 'Stanton', 'system', { system: null, places: 117 }),
  place('pyro', 'Pyro', 'system', { system: null, places: 59 }),
  place('hurston', 'Hurston', 'planet', { places: 23, services: { hab: 7, refuel: 13 } }),
  place('crusader', 'Crusader', 'planet', { places: 5 }),
  place('daymar', 'Daymar', 'moon', { parent: 'Crusader', places: 7, services: { refuel: 2, trade: 6 } }),
  place('everus-harbor', 'Everus Harbor', 'station', { parent: 'Hurston', services: { hab: 1, clinic: 1 }, armistice: true }),
  place('hur-l3', 'HUR-L3 Thundering Express Station', 'station', { parent: 'Hurston', services: { refuel: 1 } }),
  place('nyx-stanton', 'Nyx Gateway (Stanton)', 'station'),
  place('nyx-pyro', 'Nyx Gateway (Pyro)', 'station', { system: 'Pyro' }),
]
const l = (id: string, name: string): Loc => ({ id, name })
const STANTON = l('StantonSolarSystem', 'Stanton System')
const PYRO = l('PyroSolarSystem', 'Pyro System')
const HURSTON = l('Stanton1', 'Hurston')
const CRUSADER = l('Stanton2', 'Crusader')
const DAYMAR = l('Stanton2b', 'Daymar')
const EVERUS = l('RR_HUR_LEO', 'Everus Harbor')
const CLINIC = l('RR_HUR_LEO_CLINIC', 'Everus Harbor Clinic')

// The game's 17 frames a second
function run(watch: ArrivalWatch) {
  let now = 1_000_000
  return (s: Partial<ArrivalSample>, ms = 1200) => {
    const out: ArrivalCue[] = []
    const eta = s.eta ?? null
    for (let t = 0; t < ms; t += 60, now += 60) {
      const cue = watch.step(
        { playing: true, menu: false, traveling: false, target: null, speed: 0, path: [], ...s, eta: eta === null ? null : Math.max(0, eta - t) },
        now,
      )
      if (cue) out.push(cue)
    }
    return out.map((c) => (c.type === 'cancel' ? 'cancel' : `${c.type} ${c.arrival.loc.name}`))
  }
}

test('the place where the player wakes up is not an arrival, the next one is', () => {
  const go = run(new ArrivalWatch(PLACES))
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS] }), [])
  assert.deepEqual(go({ path: [STANTON, HURSTON] }), [], 'out of the station, still around Hurston')
  assert.deepEqual(go({ path: [STANTON, CRUSADER, DAYMAR] }), ['arrive Daymar'])
  assert.deepEqual(go({ path: [STANTON, CRUSADER] }), [])
  assert.deepEqual(go({ path: [STANTON, CRUSADER, DAYMAR] }), [], 'back within a minute')
  go({ path: [STANTON, CRUSADER] }, 61_000)
  assert.deepEqual(go({ path: [STANTON, CRUSADER, DAYMAR] }), ['arrive Daymar'])
})

test('a path that flickers announces nothing', () => {
  const go = run(new ArrivalWatch(PLACES))
  go({ path: [STANTON, HURSTON] })
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS] }, 300), [])
  assert.deepEqual(go({ path: [STANTON, HURSTON] }), [])
})

test('a jump: the title grows over its last moments and lands once', () => {
  const go = run(new ArrivalWatch(PLACES))
  go({ path: [STANTON, CRUSADER] })
  assert.deepEqual(go({ path: [STANTON], traveling: true, target: EVERUS, eta: 3000 }, 3000), ['approach Everus Harbor'])
  assert.deepEqual(go({ path: [STANTON] }, 600), ['arrive Everus Harbor'])
  // The planet's zone comes first, then the station's
  assert.deepEqual(go({ path: [STANTON, HURSTON] }), [])
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS] }), [])
})

test('a jump cut short takes the title back', () => {
  const go = run(new ArrivalWatch(PLACES))
  go({ path: [STANTON, CRUSADER] })
  assert.deepEqual(go({ path: [STANTON], traveling: true, target: EVERUS, eta: 750 }, 120), ['approach Everus Harbor'])
  assert.deepEqual(go({ path: [STANTON] }), ['cancel'])
})

test('without the approach, the title waits for the drive to let go', () => {
  const go = run(new ArrivalWatch(PLACES, false))
  go({ path: [STANTON, CRUSADER] })
  assert.deepEqual(go({ path: [STANTON, HURSTON], traveling: true, target: HURSTON, eta: 2000 }, 2000), [])
  assert.deepEqual(go({ path: [STANTON, HURSTON] }), ['arrive Hurston'])
})

test('a room inside a known place is that place', () => {
  const go = run(new ArrivalWatch(PLACES))
  go({ path: [STANTON, HURSTON] })
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS, CLINIC] }), ['arrive Everus Harbor'])
  go({ path: [STANTON, HURSTON, EVERUS] }, 61_000)
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS, CLINIC] }), [], 'already there')
})

test('another system is announced at the end of the tunnel, its gateway is not', () => {
  const go = run(new ArrivalWatch(PLACES))
  const gate = l('RR_JP_PyroStanton', 'Stanton Gateway')
  go({ path: [STANTON] })
  assert.deepEqual(go({ path: [PYRO, gate], speed: 0 }, 5000), [])
  assert.deepEqual(go({ path: [PYRO, gate], speed: 900 }), ['arrive Pyro System'])
  assert.deepEqual(go({ path: [PYRO] }), [])
  assert.deepEqual(go({ path: [PYRO, gate] }), [])
})

test('nothing after a death, in a menu or out of the game', () => {
  const go = run(new ArrivalWatch(PLACES))
  go({ path: [STANTON, HURSTON] })
  go({ playing: false }, 100)
  assert.deepEqual(go({ path: [STANTON, CRUSADER, DAYMAR] }), [])
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS], menu: true }), [])
  assert.deepEqual(go({ path: [STANTON, HURSTON, EVERUS] }), [])
})

test('a gateway named alike in two systems is the one of this system', () => {
  assert.equal(findPlace(PLACES, l('RR_JP_StantonMagnus', 'Nyx Gateway'), [STANTON])?.slug, 'nyx-stanton')
  assert.equal(findPlace(PLACES, l('RR_JP_PyroNyx', 'Nyx Gateway'), [PYRO])?.slug, 'nyx-pyro')
  assert.equal(findPlace(PLACES, l('X', 'Nyx Gateway'), []), null)
})

test('the title says what the site knows, and nothing more', () => {
  const of = (x: Loc, above: Loc[]) => arrivalCard({ loc: x, above, place: findPlace(PLACES, x, above) })
  const station = of(EVERUS, [STANTON, HURSTON])
  assert.deepEqual(station.where, ['Hurston', 'Stanton'])
  assert.deepEqual(station.count, { of: 'services', n: 2 })
  assert.equal(station.safe, true)
  const moon = of(DAYMAR, [STANTON, CRUSADER])
  assert.deepEqual(moon.count, { of: 'places', n: 7 })
  assert.deepEqual(moon.services, [
    { id: 'trade', n: 6 },
    { id: 'refuel', n: 2 },
  ])
  const l3 = of(l('RR_HUR_L3', 'HUR-L3 Thundering Express Station'), [STANTON])
  assert.deepEqual([l3.title, l3.full], ['HUR-L3', 'Thundering Express Station'])
  const unknown = of(l('Onyx_1', 'Onyx Facility S1B2'), [STANTON, HURSTON])
  assert.deepEqual([unknown.title, unknown.kind, unknown.where, unknown.count], ['Onyx Facility S1B2', null, ['Hurston', 'Stanton'], null])
})

test('the frames are read as the game sends them', () => {
  const frame = {
    game: { state: 'GAME_STATE_IN_GAME' },
    vehicle: {
      state: {
        flight: { instruments: { speed: 1200 } },
        quantum_travel: { state: 'QUANTUM_TRAVEL_STATE_TRAVELING', eta_seconds: 0.6, destination: { id: 'Stanton2b', display_name: 'Daymar' } },
      },
    },
    actor: { state: { location: { hierarchy: [{ id: 'StantonSolarSystem', display_name: 'Stanton  System' }] } } },
  }
  const state = merge(emptyState(), [{ at: 10, frame }])
  const s = arrivalSample(state, 0)
  assert.deepEqual(s, { playing: true, menu: false, traveling: true, target: DAYMAR, eta: 600, speed: 1200, path: [STANTON] })
  const dead = merge(state, [{ at: 20, frame: { events: { events: [{ type: 'GAME_EVENT_TYPE_ACTOR_DEAD' }] } } }])
  assert.equal(arrivalSample(dead, 10).playing, false)
  assert.equal(arrivalSample(dead, 20).playing, true)
})

test('settings out of bounds come back in', () => {
  const p = arrivalPrefs({ size: 9, hold: 'x', color: 'pink', at: 'top', on: false, theme: 'tartan' })
  assert.deepEqual([p.size, p.hold, p.color, p.at, p.on, p.theme], [1.3, 4, 'theme', 'top', false, 'screen'])
  assert.equal(arrivalPrefs({ theme: 'brass' }).theme, 'brass')
})

test('every place of the star map reaches the app with its kind', () => {
  const all = (sample as unknown as DesktopBundle).places ?? []
  assert.ok(all.every((p) => p.kind))
  assert.ok(all.some((p) => p.kind === 'system'))
})
