import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEMO_GEAR, fits, loadout, moduleLabel, type Worn } from '../core/lib/gear'
import { cleanLayout, defaultLayout, pageFor } from '../core/lib/phone'
import type { TelemetryView } from '../core/lib/telemetry-view'

test('a magazine fits its gun and its colours only', () => {
  assert.ok(fits('volt_rifle_energy_01_mag', 'volt_rifle_energy_01_black01'))
  assert.ok(fits('volt_rifle_energy_01_mag', 'volt_rifle_energy_01'))
  assert.ok(!fits('volt_rifle_energy_01_mag', 'volt_rifle_energy_011'))
  assert.ok(!fits('klwe_pistol_energy_01_mag', 'volt_rifle_energy_01'))
})

test('the gear reads as the gun held, what is left, modules and the armour', () => {
  const l = loadout(DEMO_GEAR)!
  assert.equal(l.hand, 'volt_rifle_energy_01')
  assert.deepEqual(l.carried, ['klwe_sniper_energy_01', 'klwe_pistol_energy_01', 'grin_multitool_01'])
  assert.deepEqual([l.mags, l.medpens, l.oxypens], [3, 2, 1])
  assert.equal(l.armor.torso?.weight, 'medium')
  assert.equal(l.undersuit, 'rsi_odyssey_undersuit_01')
  assert.equal(l.backpack?.weight, 'medium')
  const tool = l.slots.find((s) => s.cls === 'grin_multitool_01')
  assert.equal(moduleLabel(tool?.parts), 'TRACTOR')
  assert.equal(loadout([]), null)
  assert.equal(loadout(undefined), null)
})

test('hands free: every spare magazine counts, a plant or a crate held is no gun', () => {
  const at = (cls: string): Worn[] => [
    { port: 'weapon_attach_hand_right', cls },
    { port: 'magazine_attach_1', cls: 'klwe_pistol_energy_01_mag' },
    { port: 'magazine_attach_2', cls: 'volt_rifle_energy_01_mag' },
    { port: 'magazine_attach_3', cls: 'grin_tool_resource_salvage_repair_01_filled' },
  ]
  for (const cls of [
    'Harvestable_Pouchweed',
    'Carryable_2H_FL_05x05x05_Commodity_food_nonperishable_a',
    'crlf_consumable_healing_01',
    'volt_rifle_energy_01_mag',
  ]) {
    const l = loadout(at(cls))!
    assert.equal(l.hand, null, cls)
    assert.equal(l.mags, 2, cls)
    assert.equal(l.medpens, 0, cls)
  }
  assert.equal(loadout(at('grin_tractor_01'))!.hand, 'grin_tractor_01')
})

test('the page follows the player, for new layouts only', () => {
  const view = (aboard: boolean, mode: string | null) => ({ aboard, player: { mode } }) as unknown as TelemetryView
  assert.equal(pageFor(view(false, null)), 'foot')
  assert.equal(pageFor(view(true, null)), 'flight')
  assert.equal(pageFor(view(true, 'mining')), 'work')
  assert.equal(pageFor(view(true, 'missile')), 'combat')
  assert.equal(pageFor({ aboard: false, player: null }), null)
  assert.equal(defaultLayout().follow, true)
  assert.equal(cleanLayout({ pages: [{ id: 'a', kind: 'foot' }] }, () => true).follow, false)
})
