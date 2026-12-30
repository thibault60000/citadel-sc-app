import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWarningTracker, evaluateWarnings, topThreat } from '../core/lib/warnings'
import type { TelemetryView } from '../core/lib/telemetry-view'
import type { Party } from '../core/lib/party'

const baseView = (): TelemetryView =>
  ({
    aboard: true,
    ship: {
      name: 'Gladius',
      className: 'AEGS_Gladius',
      landed: false,
      gear: 'retracted',
      masterMode: 'scm',
      hull: 1,
      power: { powerplants: true, shield_generators: true },
      annunciators: { misl: 'off', radr: 'off', pwr: 'nominal' },
      shields: { level: 1, faces: [1, 1] },
      quantum: { state: 'off', spool: 0, calibration: 0, destination: null, eta: null, distance: null },
      instruments: {
        speed: 120,
        altitude: 500,
        radarAltitude: 500,
        vsi: 0,
        hydrogen: 0.9,
        quantum: 0.9,
        heading: 90,
        density: 1,
        g: null,
        boost: { engaged: false, output: 0, reserves: 1, critical: false },
      },
    },
    player: {
      env: { breathable: true, temperature: 20, radiation: 0 },
      vitals: { health: { ratio: 1 }, oxygen: { ratio: 1 }, intoxication: 0 },
      location: { path: ['Stanton', 'Orison'], jurisdiction: 'Crusader', armistice: true },
    },
  }) as unknown as TelemetryView

test('detects incoming missile with highest priority over radar lock', () => {
  const tr = createWarningTracker()
  const v = baseView()
  v.ship!.annunciators!.misl = 'major-flash'
  v.ship!.annunciators!.radr = 'major'
  const active = evaluateWarnings(v, null, tr, { lowFly: false, rrrCheck: false }, 1000)
  assert.equal(topThreat(active)?.id, 'incoming')
  assert.ok(!active.includes('radar'))
})

test('shields down only triggers after shields were seen up in SCM', () => {
  const tr = createWarningTracker()
  const v = baseView()
  v.ship!.shields = { level: 0, faces: [0, 0] }
  assert.ok(!evaluateWarnings(v, null, tr, { lowFly: false, rrrCheck: false }, 1000).includes('shields'))
  v.ship!.shields = { level: 0.8, faces: [0.8, 0.8] }
  assert.ok(!evaluateWarnings(v, null, tr, { lowFly: false, rrrCheck: false }, 2000).includes('shields'))
  v.ship!.shields = { level: 0, faces: [0, 0] }
  assert.ok(evaluateWarnings(v, null, tr, { lowFly: false, rrrCheck: false }, 3000).includes('shields'))
})

test('detects helmet off in vacuum and overdose BDL', () => {
  const tr = createWarningTracker()
  const v = baseView()
  v.aboard = false
  v.player!.env!.breathable = false
  v.player!.vitals!.intoxication = 2.5
  const party = { helmetWhere: 'hook' } as unknown as Party
  const active = evaluateWarnings(v, party, tr, { lowFly: false, rrrCheck: false }, 1000)
  assert.ok(active.includes('oxygen'))
  assert.ok(active.includes('overdose'))
})

test('lowFly mutes pull-up and terrain warnings', () => {
  const tr = createWarningTracker()
  const v = baseView()
  v.ship!.instruments!.radarAltitude = 100
  v.ship!.instruments!.vsi = -60
  const loud = evaluateWarnings(v, null, tr, { lowFly: false, rrrCheck: false }, 1000)
  assert.ok(loud.includes('pull'))
  const quiet = evaluateWarnings(v, null, tr, { lowFly: true, rrrCheck: false }, 2000)
  assert.ok(!quiet.includes('pull') && !quiet.includes('terrain'))
})
