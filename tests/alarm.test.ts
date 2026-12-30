import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alarmsOf, groundIn } from '../core/lib/alarm'
import type { TelemetryView } from '../core/lib/telemetry-view'

// Only what the alarm reads
const view = (ship: object | null, player: object | null = null) => ({ aboard: !!ship, ship, player }) as unknown as TelemetryView
const flying = { hydrogen: 1, quantum: 1, radarAltitude: 500, vsi: 0, g: { current: 1 }, boost: { critical: false } }
const ids = (v: TelemetryView) => alarmsOf(v).map((a) => `${a.id}:${a.level}`)

test('nothing to call out', () => {
  assert.deepEqual(ids(view({ hull: 1, shields: { level: 1 }, instruments: flying })), [])
  assert.deepEqual(ids(view(null)), [])
})

test('the ground is only announced while falling towards it', () => {
  assert.equal(groundIn(500, -50), 10)
  assert.equal(groundIn(20, -3), null)
  assert.equal(groundIn(500, 40), null)
  assert.deepEqual(ids(view({ instruments: { ...flying, vsi: -50 } })), ['sink:warn'])
  assert.deepEqual(ids(view({ instruments: { ...flying, vsi: -100 } })), ['pullup:alert'])
  assert.deepEqual(ids(view({ landed: true, instruments: { ...flying, vsi: -100 } })), [])
})

test('an alert comes before a warning, a missile before all', () => {
  const v = view({ hull: 0.1, shields: { level: 0.2 }, annunciators: { misl: 'major' }, instruments: flying }, { vitals: { health: { ratio: 0.4 } } })
  assert.deepEqual(ids(v), ['missile:alert', 'hull:alert', 'health:warn', 'shields:warn'])
})

test('shields switched off and a tank the ship lacks stay quiet', () => {
  assert.deepEqual(ids(view({ shields: { level: 0 }, power: { shield_generators: false }, instruments: { ...flying, quantum: 3.4e38 } })), [])
})
