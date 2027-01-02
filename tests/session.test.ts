import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aroundOf, dropsOf, missionOf } from '../core/lib/known'
import type { DesktopMission } from '../core/lib/pack'
import { demoSession, netOf, perHour, totalsOf } from '../core/lib/session'
import { migrateSettings } from '../src/settings-migration'

const mission = (title: string, over: Partial<DesktopMission> = {}) =>
  ({ id: title, title, en: title, blueprints: [], systems: [], enemies: null, ...over }) as unknown as DesktopMission

test('a contract is found by its title, blanks included, and the closest one wins', () => {
  const list = [mission('Hunting [TARGET]'), mission('Hunting [TARGET] at [LOCATION] Station'), mission('Élimination')]
  assert.equal(missionOf(list, 'Hunting Someone at Blue Station')?.title, list[1].title)
  assert.equal(missionOf(list, 'Hunting Someone')?.title, list[0].title)
  assert.equal(missionOf(list, 'elimination')?.title, 'Élimination')
  // Labels added by a text pack, in tags or not.
  assert.equal(missionOf(list, 'Hunting Someone at Blue Station <EM4>[Ship]</EM4>')?.title, list[1].title)
  assert.equal(missionOf([mission('Remove Sample Forces')], 'Remove Sample Forces · Ship')?.title, 'Remove Sample Forces')
  assert.equal(missionOf([mission('Remove Sample Forces')], 'Remove Sample Forceship'), null)
  assert.equal(missionOf(list, 'Escort'), null)
})

test('owned blueprints are recognised by any of their names', () => {
  const m = mission('x', { blueprints: ['Alpha Gun', 'Beta Gun'] })
  const names = [{ name: 'Alpha Gun', shown: 'Canon Alpha', aliases: [] }]
  assert.deepEqual(
    dropsOf(m, names, ['CANON ALPHA']).map((d) => d.has),
    [true, false],
  )
})

test('hostiles come from the place when known, otherwise from the contracts of the system', () => {
  const enemies = { min: 1, max: 2, ships: ['Ship A'], faction: 'Gang' }
  const missions = [
    mission('a', { systems: ['Nowhere'], enemies }),
    mission('b', { systems: ['Nowhere'], enemies }),
    mission('c', { systems: ['Other'], enemies }),
  ]
  const places = [
    { slug: 'n', name: 'Nowhere', system: null, kind: 'system' as const },
    { slug: 'p', name: 'Rock', system: 'Nowhere' },
  ]
  const around = aroundOf(['Nowhere', 'Rock'], places, missions)
  assert.deepEqual([around.system, around.exact, around.hostiles], ['Nowhere', false, [{ faction: 'Gang', ships: ['Ship A'], contracts: 2 }]])
  const own = [{ faction: 'Locals', ships: [], contracts: 1 }]
  assert.deepEqual(aroundOf(['Nowhere', 'Rock'], [places[0], { ...places[1], hostiles: own }], missions).hostiles, own)
})

test('figures of a session', () => {
  assert.equal(perHour(5000, 60), null)
  assert.equal(perHour(5000, 1800), 10_000)
  const { past } = demoSession(1e12)
  assert.equal(
    totalsOf(past).net,
    past.reduce((n, s) => n + netOf(s), 0),
  )
})

test('the Stats tab is added once to the default tabs, never to hand-made ones', () => {
  const scene = { cols: 48, rows: 27, gap: 4, skin: 'glass', items: [] }
  const screen = (ids: string[]) => ({ id: 'x', w: 1920, h: 1080, scene, tabs: ids.map((id) => ({ id, name: id, scene })) })
  const tabs = (raw: Record<string, unknown>) => (migrateSettings(raw).screens as { tabs: { id: string }[] }[]).map((s) => s.tabs.map((x) => x.id))
  const raw = { layoutVersion: 3, screens: [screen(['ship', 'social']), screen(['mine'])] }
  assert.deepEqual(tabs(raw), [['ship', 'social', 'stats'], ['mine']])
  assert.deepEqual(tabs({ ...raw, statsTab: true }), [['ship', 'social'], ['mine']])
})
