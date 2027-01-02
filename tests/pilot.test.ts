import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultFit, fitGear, resolveModel, type PilotIndex } from '../core/components/cockpit/holo/pilotIndex.ts'

const AT = [0, 1, 0, 0, 0, 0, 1] as const
const index: PilotIndex = {
  version: 2,
  defaults: { torso: 'core', backpack: 'pack' },
  models: {
    core: { d: 'items', t: 'torso', s: { backpack: [...AT, 'loc'], wep_stocked_2: [...AT, 'right'] } },
    pack: { d: 'items', t: 'backpack', o: { loc: [...AT] }, s: { wep_stocked_2: [...AT, 'right'] } },
    lid: { d: 'items', t: 'helmet' },
    hair: { d: 'items', t: 'hair' },
    rifle: { d: 'guns', t: 'gun', o: { right: [...AT] }, s: { optics_attach: [...AT] } },
    scope: { d: 'guns', t: 'part' },
  },
  items: {
    aaa_core_01_01: 'core',
    aaa_pack_01: 'pack',
    aaa_lid_01: 'lid',
    hair_60: 'hair',
    aaa_rifle_01: 'rifle',
    aaa_rifle_01_mag: 'scope',
    bbb_scope_01: 'scope',
  },
}
const worn = (...list: [string, string, string[]?][]) => list.map(([port, cls, parts]) => ({ port, cls, parts }))
const models = (helmet: 'on' | 'hook', ...list: [string, string, string[]?][]) => fitGear(index, { helmet, worn: worn(...list) }).map((f) => f.model)

test('an unknown colour borrows its sibling, an unknown item shows nothing', () => {
  assert.equal(resolveModel(index, 'AAA_Core_01_01'), 'core')
  assert.equal(resolveModel(index, 'aaa_core_01_99'), 'core')
  assert.equal(resolveModel(index, 'aaa_rifle_01_gold01'), 'rifle')
  assert.equal(resolveModel(index, 'zzz_core_01_01'), null)
})

test('a rifle hangs from the backpack when there is one, with its scope', () => {
  const bare = fitGear(index, {
    helmet: 'on',
    worn: worn(['Armor_Torso', 'aaa_core_01_01'], ['wep_stocked_2', 'aaa_rifle_01', ['optics_attach:bbb_scope_01']]),
  })
  assert.deepEqual(
    bare.map((f) => [f.model, f.at?.length ?? 0]),
    [
      ['core', 0],
      ['rifle', 1],
      ['scope', 2],
    ],
  )
  const packed = fitGear(index, { helmet: 'on', worn: worn(['Armor_Torso', 'aaa_core_01_01'], ['backpack', 'aaa_pack_01'], ['wep_stocked_2', 'aaa_rifle_01']) })
  assert.equal(packed.find((f) => f.model === 'rifle')?.at?.length, 2)
})

test('hair shows only without a helmet on', () => {
  assert.deepEqual(models('on', ['Hair_ItemPort', 'hair_60'], ['Armor_Helmet', 'aaa_lid_01']), ['lid'])
  assert.deepEqual(models('hook', ['Hair_ItemPort', 'hair_60'], ['helmethook_attach', 'aaa_lid_01']), ['hair', 'lid'])
})

test('the default outfit wears its backpack', () => {
  assert.deepEqual(
    defaultFit(index).map((f) => [f.model, f.at?.length ?? 0]),
    [
      ['core', 0],
      ['pack', 1],
    ],
  )
})
