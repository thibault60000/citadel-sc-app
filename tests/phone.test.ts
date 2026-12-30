import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overlaps } from '../core/lib/board'
import { cleanLayout, defaultLayout, MAX_PAGES, movePage, PHONE_KINDS, phoneGrid, turned, turnOf, type PhonePage } from '../core/lib/phone'
import type { Scene } from '../core/lib/scene'
import { pageScene } from '../core/components/cockpit/phone-pages'
import { minCells } from '../core/components/cockpit/widgets'

const known = (id: string) => ['speed', 'note'].includes(id)
// A small phone, a big one, a tablet; upright, then on their side with the browser's bars
const ROOMS = [
  { w: 348, h: 480 },
  { w: 378, h: 595 },
  { w: 418, h: 760 },
  { w: 756, h: 960 },
  { w: 590, h: 300 },
  { w: 760, h: 328 },
  { w: 1010, h: 690 },
]

const sound = (s: Scene, room: { w: number; h: number }) => {
  for (const [i, a] of s.items.entries()) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= s.cols && a.y + a.h <= s.rows, `${a.id} leaves the page`)
    assert.ok(
      s.items.every((b, j) => i === j || !overlaps(a, b)),
      `${a.id} covers another`,
    )
    const m = minCells(a.id, room.w / s.cols, room.h / s.rows, s.gap)
    assert.ok(a.w >= Math.min(m.w, s.cols) && a.h >= Math.min(m.h, s.rows), `${a.id} is too small to read`)
  }
}

test('every starting page is whole on every device, and always shows', () => {
  for (const room of ROOMS)
    for (const kind of PHONE_KINDS) {
      const s = pageScene({ id: 'p', kind }, room)
      sound(s, room)
      assert.ok(s.items.every((it) => it.when === 'always'))
      if (kind !== 'blank') assert.ok(s.items.length >= 3, `${kind} on ${room.w} x ${room.h}`)
    }
})

test('the side never arranged follows the other one', () => {
  const tall = ROOMS[1]
  const wide = ROOMS[5]
  const own = pageScene({ id: 'p', kind: 'combat' }, tall)
  const page: PhonePage = { id: 'p', kind: 'combat', tall: { ...own, items: own.items.slice(0, 3) } }
  const other = pageScene(page, wide)
  sound(other, wide)
  assert.deepEqual(
    other.items.map((x) => x.id).sort(),
    own.items
      .slice(0, 3)
      .map((x) => x.id)
      .sort(),
  )
  // Both arranged: each its own
  assert.equal(pageScene({ ...page, wide: { ...other, items: [] } }, wide).items.length, 0)
  assert.equal(pageScene({ ...page, wide: { ...other, items: [] } }, tall).items.length, 3)
})

test('turned: nobody overlaps, nobody under its smallest size', () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ key: `k${i}`, id: 'speed', x: 0, y: i * 2, w: 12, h: 2 }))
  const s = turned({ cols: 12, rows: 18, gap: 6, skin: 'glass', items }, 24, 10, () => ({ w: 3, h: 2 }))
  assert.ok(s.items.every((a, i) => s.items.every((b, j) => i === j || !overlaps(a, b))))
  assert.ok(s.items.every((a) => a.w >= 3 && a.h >= 2 && a.x + a.w <= 24 && a.y + a.h <= 10))
  assert.equal(s.items.length, 9)
})

test('a layout read back: the default one for nothing, odd pages dropped', () => {
  assert.deepEqual(cleanLayout(null, known), defaultLayout())
  assert.deepEqual(cleanLayout({ pages: [] }, known), defaultLayout())
  const l = cleanLayout(
    { awake: false, pages: [{ id: 'a', kind: 'flight', name: '  My flight ' }, { id: 'a', kind: 'foot' }, { id: '../x' }, 3, { id: 'b', kind: 'zzz' }] },
    known,
  )
  assert.deepEqual(l, {
    awake: false,
    follow: false,
    pages: [
      { id: 'a', kind: 'flight', name: 'My flight' },
      { id: 'b', kind: 'blank' },
    ],
  })
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, kind: 'blank' }))
  assert.equal(cleanLayout({ pages: many }, known).pages.length, MAX_PAGES)
})

test('pages move one place, and stop at the ends', () => {
  const p = defaultLayout().pages
  assert.deepEqual(
    movePage(p, 'combat', -1).map((x) => x.id),
    ['combat', 'flight', 'work', 'foot', 'group'],
  )
  assert.equal(movePage(p, 'flight', -1), p)
  assert.equal(movePage(p, 'group', 1), p)
})

test('the grid keeps cells a finger can hit', () => {
  assert.equal(turnOf({ w: 390, h: 600 }), 'tall')
  assert.equal(turnOf({ w: 800, h: 300 }), 'wide')
  for (const r of ROOMS) assert.ok(r.w / phoneGrid(r).cols >= 24)
})

test('a phone keeps the theme of its pages, never one that does not exist', () => {
  const pages = [{ id: 'a', kind: 'flight' }]
  assert.equal(cleanLayout({ pages, skin: 'brass' }, known).skin, 'brass')
  assert.equal(cleanLayout({ pages, skin: 'wood' }, known).skin, undefined)
  assert.equal(pageScene({ id: 'a', kind: 'flight' }, ROOMS[1], 'neon').skin, 'neon')
})
