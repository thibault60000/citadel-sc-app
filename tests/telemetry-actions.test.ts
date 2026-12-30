import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  actionFor,
  answerOf,
  ASSIST_FUNCTIONS,
  bindFunction,
  emptyState,
  groupOf,
  GUNNERY_FUNCTIONS,
  isAxisAction,
  merge,
  view,
  visibleActions,
} from '../core/lib/telemetry'

// The simulated game's actions, as ListTriggerableActions gives them.
const mockActions = () => {
  const rust = readFileSync(new URL('../src-tauri/telemetry/src/mock/actions.rs', import.meta.url), 'utf8')
  return [...rust.matchAll(/\("([a-z0-9_]+)", "([a-z_]+)"\)/g)].map((m) => ({ name: m[1], category: m[2], holdable: false }))
}

test('the trades of the December actions get their own group, whatever their category', () => {
  const g = (name: string, category = 'brand_new') => groupOf({ name, category, holdable: false })
  assert.equal(g('v_toggle_mining_laser_type'), 'mining')
  assert.equal(g('v_mining_use_consumable2'), 'mining')
  assert.equal(g('v_jettison_volatile_cargo', 'spaceship_general'), 'mining')
  assert.equal(g('v_salvage_increase_beam_spacing'), 'salvage')
  assert.equal(g('v_scanning_trigger_scan'), 'scanning')
  assert.equal(g('v_weapon_pip_lag_toggle'), 'weapons')
  assert.equal(g('headtrack_recenter'), 'headset')
  assert.equal(g('vr_hmd_toggle'), 'headset')
  assert.equal(g('toggle_helmet'), 'player')
  assert.equal(g('v_lights_on', 'lights_controller'), 'lights')
  assert.equal(g('v_brand_new_thing'), 'other')
  const groups = visibleActions(mockActions(), false).map((x) => x.group)
  for (const want of ['mining', 'salvage', 'scanning', 'weapons', 'headset'] as const) assert.ok(groups.includes(want), want)
  assert.ok(visibleActions(mockActions(), false, 'mining').every((x) => x.group === 'mining'))
})

test('axis actions are told apart, a mode toggle is not one', () => {
  for (const n of ['v_pitch', 'v_mining_throttle', 'v_strafe_lateral', 'v_throttle_abs', 'v_mining_laser_power_increase']) assert.ok(isAxisAction(n), n)
  for (const n of ['v_throttle_mode_toggle', 'v_speed_range_up', 'v_mining_use_consumable1', 'v_lights_on']) assert.ok(!isAxisAction(n), n)
})

test('assists and gunnery keys find their actions in the list of the moment', () => {
  const available = new Set(mockActions().map((a) => a.name))
  const limiter = bindFunction(
    ASSIST_FUNCTIONS.find((f) => f.id === 'limiter')!,
    available,
  )
  assert.equal(limiter.on, 'v_speed_limiter_on')
  assert.equal(limiter.off, 'v_speed_limiter_off')
  const gravity = bindFunction(
    ASSIST_FUNCTIONS.find((f) => f.id === 'gravity')!,
    available,
  )
  assert.equal(gravity.toggle, 'v_ifcs_gravity_compensation_toggle')
  const gimbal = bindFunction(
    GUNNERY_FUNCTIONS.find((f) => f.id === 'gimbal')!,
    available,
  )
  assert.equal(gimbal.toggle, 'v_weapon_gimbal_lock_toggle')
  // The salvage heads' gimbal is not the guns'
  assert.ok(!GUNNERY_FUNCTIONS.some((f) => f.find!.test('v_salvage_toggle_gimbal_mode')))
  // Nothing in the list: no key
  const none = bindFunction(
    ASSIST_FUNCTIONS.find((f) => f.id === 'wind')!,
    available,
  )
  assert.equal(actionFor(none, true, false, available), null)
})

test('the gunnery settings are read in the stream and driven by a toggle on a known state', () => {
  const frame = { weapons: { settings: { gimbals_locked: true } } }
  const v = view(merge(emptyState(), [{ at: 0, frame }]), 10)
  const gimbal = GUNNERY_FUNCTIONS.find((f) => f.id === 'gimbal')!
  const stagger = GUNNERY_FUNCTIONS.find((f) => f.id === 'stagger')!
  assert.equal(gimbal.read(v), true)
  // A whole section: absent means off
  assert.equal(stagger.read(v), false)
  const available = new Set(['v_weapon_gimbal_lock_toggle'])
  assert.equal(actionFor(bindFunction(gimbal, available), false, true, available), 'v_weapon_gimbal_lock_toggle')
  assert.equal(gimbal.read(view(merge(emptyState(), [{ at: 0, frame }]), 10_000)), null)
})

test('a refused passphrase is its own answer', () => {
  assert.equal(answerOf('UNAUTHENTICATED'), 'locked')
  assert.equal(answerOf('PERMISSION_DENIED'), 'locked')
  assert.equal(answerOf('TRIGGER_GAME_ACTION_STATUS_FILTERED'), 'refused')
})
