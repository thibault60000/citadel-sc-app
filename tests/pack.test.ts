import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rewardText, type DesktopBundle } from '../core/lib/pack'
import json from '../src/sample/bundle.json'

const sample = json as unknown as DesktopBundle

test('rewards read short', () => {
  assert.equal(rewardText(12500, 18000), '12,5k–18k')
  assert.equal(rewardText(1_200_000, 1_200_000, '.'), '1.2M')
  assert.equal(rewardText(null, null), null)
})

test('ships carry the path of their 3D hologram', () => {
  const ships = sample.ships ?? []
  const holo = ships.filter((s) => s.holo)
  assert.ok(holo.length > 0)
  for (const s of holo) assert.match(s.holo!, /^\/mockups\/[0-9a-f]{16}$/)
  const titan = ships.find((s) => s.cls === 'AEGS_Avenger_Titan')
  assert.ok(titan?.holo)
})
