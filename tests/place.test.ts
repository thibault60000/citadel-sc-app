import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildMissionPins } from '../core/components/cockpit/widgets/starmapHelpers'
import { BODIES, locationOf, planRoutes, POIS } from '../core/lib/mapdata'
import type { Channel } from '../src/api'
import { replacementFor } from '../src/channel'

const channel = (name: string, has_log = true): Channel => ({ dir: `C:\\SC\\${name}`, name, has_log, version: null })

const at = (path: string[], armistice: boolean) => locationOf({ path, armistice })

test('a saved game folder that is gone gives way to LIVE', () => {
  const live = channel('LIVE')
  const ptu = channel('PTU')
  assert.equal(replacementFor(channel('PTU', false), [live])?.name, 'LIVE')
  assert.equal(replacementFor(null, [ptu, live])?.name, 'LIVE')
  assert.equal(replacementFor(ptu, [live, ptu]), null)
  // Installed but never launched, or in a folder the app does not search.
  assert.equal(replacementFor(channel('PTU', false), [live, channel('PTU', false)]), null)
  assert.equal(replacementFor(ptu, [live]), null)
  assert.equal(replacementFor(channel('PTU', false), []), null)
})

test('the armistice on Delamar is Levski', () => {
  assert.equal(at(['Nyx', 'Delamar'], true).poi?.id, 'levski')
  assert.equal(at(['Nyx', 'Delamar'], false).poi, null)
  assert.equal(at(['Nyx', 'Delamar', 'Levski'], false).poi?.id, 'levski')
  assert.equal(at(['Stanton', 'Hurston'], true).poi, null)
  assert.equal(locationOf(null).body, null)
})

test('a contract without a place gets no spot on the map', () => {
  const [pin] = buildMissionPins(null, [{ id: 'a', title: 'Test Delivery to System', objective: 'Need 0/1 of Test Water' }], 'nyx')
  assert.equal(pin.nodeId, null)
  assert.equal(pin.bodyId, null)
  assert.equal(pin.sys, 'nyx')
  const [levski] = buildMissionPins(null, [{ id: 'b', title: 'Delivery', objective: 'Bring it to Levski' }], 'stanton')
  assert.equal(levski.nodeId, 'levski')
})

test('a gateway is the one of the current system', () => {
  assert.equal(at(['Stanton', 'Nyx Gateway'], true).poi?.id, 'jp-stanton-nyx')
  assert.equal(at(['Pyro', 'Nyx Gateway'], true).poi?.id, 'jp-pyro-nyx')
  assert.equal(at(['Nyx', 'Stanton Gateway'], true).poi?.id, 'jp-nyx-stanton')
})

test('Nyx only has what is in the game', () => {
  const ids = BODIES.filter((b) => b.sys === 'nyx').map((b) => b.id)
  assert.deepEqual(ids, ['nyx', 'nyx1', 'delamar'])
  assert.equal(POIS.filter((p) => p.body === 'nyx1').length, 25)
  assert.equal(at(['Nyx', 'Nyx I', "Nam's Hub"], true).poi?.id, 'nam-s-hub')
  // Delta is drawn beside Nyx I, but the route knows it is next to it.
  const [route] = planRoutes(['pss-delta', 'nyx1'])
  assert.ok(route.totalMkm < 0.1)
})
