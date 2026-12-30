import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Placed } from '../core/lib/board'
import { sideRoom, turned } from '../core/lib/phone'
import { cleanScene } from '../core/lib/scene'
import { addTo, copyOf, emptyScene, extraOf, inView, isFree, settle, sharing, withItem } from '../core/components/cockpit/scenes'
import { isWidget } from '../core/components/cockpit/widgets'

const SCREEN = { w: 1920, h: 1080 }
const empty = emptyScene(SCREEN)
const at = (key: string, id: string, when: Placed['when'], x = 4, y = 4): Placed => ({ key, id, x, y, w: 10, h: 8, when })
const ship = at('s', 'speed', 'ship')
const foot = at('f', 'vitals', 'foot')

test('a ship instrument and one for walking share a place, two shown together never do', () => {
  const s = { ...empty, items: [ship, foot] }
  assert.equal(settle(s, SCREEN), s)
  assert.ok(isFree([ship], foot, 'foot'))
  for (const when of ['ship', 'always'] as const) assert.ok(!isFree([ship], foot, when))
  assert.ok(!isFree([foot], ship, 'always'))
  assert.deepEqual(
    sharing(s.items, ship).map((x) => x.key),
    ['f'],
  )
  // A ship's instrument that says nothing is one
  assert.ok(isFree([{ ...ship, when: undefined }], foot, 'foot'))
  // Kept in the settings, then read back
  assert.deepEqual(
    settle(cleanScene(JSON.parse(JSON.stringify(s)), isWidget)!, SCREEN).items.map((x) => [x.x, x.y]),
    [
      [4, 4],
      [4, 4],
    ],
  )
  // Two of the same moment: the second gives way
  const moved = settle({ ...empty, items: [ship, at('t', 'tanks', 'ship')] }, SCREEN).items
  assert.ok(isFree([moved[0]], moved[1], 'ship'))
})

test('a view shows its own widgets and those always there, and adds its own', () => {
  const clock = at('c', 'clock', 'always', 30)
  const all = [ship, foot, clock]
  assert.deepEqual(
    [all.filter((x) => inView(x, 'ship')), all.filter((x) => inView(x, 'foot')), all.filter((x) => inView(x, 'all'))],
    [[ship, clock], [foot, clock], all],
  )
  const s = { ...empty, items: [{ ...ship, x: 0, y: 0 }] }
  const added = addTo(s, 'vitals', SCREEN, extraOf('vitals', 'foot'))!
  assert.deepEqual([added.when, added.x, added.y], ['foot', 0, 0])
  assert.notEqual(addTo(s, 'vitals', SCREEN, extraOf('vitals'))!.x, 0)
  assert.equal(copyOf({ ...empty, items: [foot] }, foot, SCREEN)!.when, 'foot')
})

test('a widget made to show with the one it shares a place with moves to a free one, or stays as it was', () => {
  const s = { ...empty, items: [ship, foot] }
  const next = withItem(s, 'f', { when: 'always' }, SCREEN)!
  assert.deepEqual(next[0], ship)
  assert.ok(isFree([ship], next[1], 'always'))
  // The look alone never moves it
  assert.deepEqual(withItem(s, 'f', { look: { fill: 50 } }, SCREEN)![1], { ...foot, look: { fill: 50 } })
  const whole = { x: 0, y: 0, w: empty.cols, h: empty.rows }
  assert.equal(withItem({ ...empty, items: [{ ...ship, ...whole }, foot] }, 'f', { when: 'ship' }, SCREEN), null)
})

test('a phone turned keeps both widgets of one place, and a side never seen has a shape', () => {
  const s = { ...empty, cols: 12, rows: 18, items: [ship, foot].map((x) => ({ ...x, x: 0, y: 0, w: 12, h: 18 })) }
  assert.equal(turned(s, 24, 10, () => ({ w: 4, h: 4 })).items.length, 2)
  assert.deepEqual(sideRoom({ w: 378, h: 595 }, 'wide'), { w: 531, h: 358 })
  for (const turn of ['tall', 'wide'] as const) assert.equal(sideRoom(null, turn).w > sideRoom(null, turn).h, turn === 'wide')
})
