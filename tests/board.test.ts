import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boardCode, cleanBoard, fit, overlaps, readBoardCode, regrid, room, settle, squeeze, type Board, type Placed } from '../core/lib/board'

const P = (key: string, x: number, y: number, w: number, h: number): Placed => ({ key, id: 'speed', x, y, w, h })
const none = (list: Placed[]) => list.every((a, i) => list.every((b, j) => i === j || !overlaps(a, b)))
const known = (id: string) => ['speed', 'value', 'note'].includes(id)

test('an instrument dropped on others pushes them down, and stays where it was dropped', () => {
  const items = [P('a', 0, 0, 4, 2), P('b', 4, 0, 4, 2), P('c', 0, 2, 4, 2)]
  const out = settle(items, { ...items[1], x: 0, y: 1 }, false)
  const b = out.find((x) => x.key === 'b')!
  assert.deepEqual([b.x, b.y], [0, 1])
  assert.ok(none(out))
  // The list keeps its order (keys and focus stay put)
  assert.deepEqual(
    out.map((x) => x.key),
    ['a', 'b', 'c'],
  )
  // What was under it went below it
  assert.ok(out.find((x) => x.key === 'a')!.y >= 3)
})

test('free placement keeps holes, the compact board fills them', () => {
  const items = [P('a', 0, 5, 3, 2)]
  assert.equal(settle(items, null, false)[0].y, 5)
  assert.equal(settle(items, null, true)[0].y, 0)
  assert.equal(squeeze([P('a', 0, 0, 3, 2), P('b', 0, 6, 3, 1)])[1].y, 2)
})

test('an instrument always fits the grid', () => {
  assert.deepEqual(fit(P('a', 10, -2, 6, 0), 12), { ...P('a', 6, 0, 6, 1) })
  assert.equal(fit(P('a', 0, 0, 30, 2), 12).w, 12)
  assert.equal(fit(P('a', 0, 0, 1, 1), 12, { w: 3, h: 2 }).w, 3)
})

test('the first room reads the board like a page', () => {
  assert.deepEqual(room([P('a', 0, 0, 6, 2)], 6, 2, 12), { x: 6, y: 0 })
  assert.deepEqual(room([P('a', 0, 0, 12, 2)], 4, 1, 12), { x: 0, y: 2 })
})

test('another number of columns keeps each share of the width', () => {
  const out = regrid([P('a', 0, 0, 6, 2), P('b', 6, 0, 6, 2)], 12, 24, false)
  assert.deepEqual(
    out.map((x) => [x.x, x.w]),
    [
      [0, 12],
      [12, 12],
    ],
  )
  assert.ok(none(regrid([P('a', 0, 0, 5, 2), P('b', 5, 0, 7, 2)], 12, 5, false)))
})

test('a kept board is cleaned: unknown instruments, odd numbers and overlaps go', () => {
  const b = cleanBoard(
    {
      name: '  ',
      cols: 99,
      row: 3,
      items: [
        { key: 'a', id: 'speed', x: 0, y: 0, w: 4, h: 3, look: { accent: 'pink', fill: 500, zoom: 120 } },
        { key: 'a', id: 'speed', x: 0, y: 0, w: 4, h: 3 },
        { key: 'x', id: 'hack', x: 0, y: 0, w: 1, h: 1 },
        { key: 'v', id: 'value', x: 0, y: 0, w: 2, h: 2, gauge: { metric: 'ping', as: 'weird', warn: 100 } },
      ],
    },
    known,
  )!
  assert.equal(b.cols, 24)
  assert.equal(b.row, 16)
  assert.equal(b.name, 'Board')
  assert.equal(b.items.length, 3)
  assert.equal(new Set(b.items.map((x) => x.key)).size, 3)
  assert.ok(none(b.items))
  assert.deepEqual(b.items[0].look, { fill: 100, zoom: 120 })
  assert.deepEqual(b.items[2].gauge, { metric: 'ping', as: 'number', warn: 100 })
  assert.equal(cleanBoard('nope', known), null)
})

test('a board travels as a code and comes back whole', () => {
  const b: Board = cleanBoard(
    { name: 'Night flight é', cols: 16, items: [{ key: 'n', id: 'note', x: 2, y: 1, w: 3, h: 2, text: 'Callsign: Nyx-1 ✦' }] },
    known,
  )!
  const code = boardCode(b)
  assert.match(code, /^CIT1:[A-Za-z0-9_-]+$/)
  const back = readBoardCode(code, known)!
  assert.notEqual(back.id, b.id)
  assert.equal(back.name, 'Night flight é')
  assert.equal(back.items[0].text, 'Callsign: Nyx-1 ✦')
  assert.equal(back.cols, 16)
  assert.equal(readBoardCode('CIT1:%%%', known), null)
  assert.equal(readBoardCode('hello world', known), null)
  assert.ok(readBoardCode(JSON.stringify({ items: [] }), known))
})
