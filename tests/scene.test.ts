import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Placed } from '../core/lib/board'
import {
  activeTabOf,
  addTab,
  cleanSaves,
  cleanScene,
  cleanScreens,
  fitScene,
  innerOf,
  lookFor,
  marginOf,
  MAX_DISPLAYS,
  regridScene,
  removeTab,
  renameTab,
  rowsFor,
  sceneFor,
  SCREEN_PRESETS,
  screensFrom,
  selectTab,
  setTabAuto,
  spot,
  stretch,
  tabsOf,
  toBack,
  toFront,
  withTabScene,
  type Scene,
} from '../core/lib/scene'

const P = (key: string, x: number, y: number, w: number, h: number): Placed => ({ key, id: 'speed', x, y, w, h })
const known = (id: string) => ['speed', 'value', 'note'].includes(id)
const scene = (items: Placed[], cols = 48, rows = 27): Scene => ({ cols, rows, gap: 6, skin: 'glass', items })

test('the grid keeps square cells on the screen', () => {
  assert.equal(rowsFor(48, 1920, 1080), 27)
  assert.equal(rowsFor(48, 3440, 1440), 20)
  assert.equal(rowsFor(48, 1920, 1200), 30)
  // Nothing known of the screen: 16:9
  assert.equal(rowsFor(48, 0, 0), 27)
})

test('an instrument stays whole on the screen, wherever it is dropped', () => {
  assert.deepEqual(fitScene(P('a', 46, 26, 6, 4), 48, 27), P('a', 42, 23, 6, 4))
  assert.deepEqual(fitScene(P('a', -3, -1, 2, 2), 48, 27), P('a', 0, 0, 2, 2))
  assert.equal(fitScene(P('a', 0, 0, 90, 2), 48, 27).w, 48)
  // The bottom row is reachable, unlike a board's endless rows
  assert.equal(fitScene(P('a', 0, 40, 3, 2), 48, 27).y, 25)
})

test('pulling an edge or a corner moves only that side', () => {
  const r = { x: 10, y: 10, w: 6, h: 4 }
  assert.deepEqual(stretch(r, 'e', 3, 0, 48, 27), { x: 10, y: 10, w: 9, h: 4 })
  assert.deepEqual(stretch(r, 'w', -2, 0, 48, 27), { x: 8, y: 10, w: 8, h: 4 })
  assert.deepEqual(stretch(r, 'n', 0, -3, 48, 27), { x: 10, y: 7, w: 6, h: 7 })
  assert.deepEqual(stretch(r, 'nw', 2, 1, 48, 27), { x: 12, y: 11, w: 4, h: 3 })
  assert.deepEqual(stretch(r, 'se', 1, 1, 48, 27), { x: 10, y: 10, w: 7, h: 5 })
  // Never smaller than the minimum, never off the screen
  assert.deepEqual(stretch(r, 'w', 20, 0, 48, 27, { w: 2, h: 2 }), { x: 14, y: 10, w: 2, h: 4 })
  assert.deepEqual(stretch(r, 'e', 99, 0, 48, 27), { x: 10, y: 10, w: 38, h: 4 })
  assert.deepEqual(stretch(r, 'n', 0, -99, 48, 27), { x: 10, y: 0, w: 6, h: 14 })
})

test('a panel mounted the other way up stays so', () => {
  const starter = () => scene([])
  const main = { w: 1920, h: 1080 }
  const read = (flip: unknown) => cleanScreens([{ id: 'p', kind: 'display', w: 1920, h: 440, flip }], known, starter, main)[1]
  assert.equal(read(true).flip, true)
  assert.equal('flip' in read('yes'), false)
})

test('a new instrument takes the first free spot', () => {
  assert.deepEqual(spot([P('a', 0, 0, 10, 4)], 6, 4, 48, 27), { x: 10, y: 0 })
  assert.deepEqual(spot([P('a', 0, 0, 48, 27)], 6, 4, 48, 27), { x: 0, y: 0 })
})

test('another grid keeps every instrument at its share of the screen', () => {
  const s = regridScene(scene([P('a', 24, 0, 24, 27), P('b', 0, 0, 12, 9)]), 24, 14)
  assert.deepEqual([s.cols, s.rows], [24, 14])
  const a = s.items.find((x) => x.key === 'a')!
  assert.deepEqual([a.x, a.w, a.y, a.h], [12, 12, 0, 14])
  const b = s.items.find((x) => x.key === 'b')!
  assert.deepEqual([b.x, b.w], [0, 6])
})

test('front and back change the drawing order only', () => {
  const items = [P('a', 0, 0, 2, 2), P('b', 1, 1, 2, 2), P('c', 2, 2, 2, 2)]
  assert.deepEqual(
    toFront(items, 'a').map((x) => x.key),
    ['b', 'c', 'a'],
  )
  assert.deepEqual(
    toBack(items, 'c').map((x) => x.key),
    ['c', 'a', 'b'],
  )
})

test('a stored scene is cleaned: free colours kept, overlaps kept, the rest dropped', () => {
  const s = cleanScene(
    {
      cols: 48,
      rows: 27,
      items: [
        { key: 'a', id: 'speed', x: 2, y: 2, w: 8, h: 6, look: { color: '#FF00aa', bg: '#123456', ink: 'red', label: 'Speed' } },
        { key: 'b', id: 'note', x: 4, y: 4, w: 8, h: 6, text: 'Hello' },
        { key: 'c', id: 'nope', x: 0, y: 0, w: 2, h: 2 },
        { key: 'a', id: 'value', x: 60, y: 60, w: 4, h: 4, gauge: { metric: 'speed', as: 'ring' } },
      ],
    },
    known,
  )!
  assert.equal(s.items.length, 3)
  assert.deepEqual(s.items[0].look, { color: '#ff00aa', bg: '#123456', label: 'Speed' })
  // They overlap, and stay so
  assert.deepEqual([s.items[1].x, s.items[1].y], [4, 4])
  assert.notEqual(s.items[2].key, 'a')
  assert.deepEqual([s.items[2].x, s.items[2].y], [44, 23])
  assert.equal(cleanScene({ nope: 1 }, known), null)
  assert.equal(cleanScene({ cols: 999, rows: 1, items: [] }, known)!.cols, 96)
})

test('a screen scale is kept within bounds, and left out at 100 %', () => {
  assert.equal(cleanScene({ ...scene([]), scale: 140 }, known)?.scale, 140)
  assert.equal(cleanScene({ ...scene([]), scale: 900 }, known)?.scale, 200)
  assert.equal('scale' in cleanScene({ ...scene([]), scale: 100 }, known)!, false)
})

const starter = () => scene([P('s', 0, 0, 4, 4)])
const main = { w: 1920, h: 1080 }

test('screens: the overlay always first, then the others, bad entries dropped', () => {
  const d = { id: 'edge', kind: 'display', monitor: 'DISPLAY2', w: 2560, h: 720, shown: true, scene: scene([P('a', 0, 0, 4, 4)]) }
  const out = cleanScreens(
    [
      d,
      { ...d },
      { ...d, id: 'Bad id!' },
      { ...d, id: 'x', scene: null, monitor: 'DISPLAY3' },
      { ...d, id: 'big', w: 99999, shown: 'yes', monitor: 'DISPLAY4' },
    ],
    known,
    starter,
    main,
  )
  assert.deepEqual(
    out.map((x) => [x.id, x.kind, x.w, x.shown]),
    [
      ['overlay', 'overlay', 1920, false],
      ['edge', 'display', 2560, true],
      ['x', 'display', 2560, true],
      ['big', 'display', 7680, false],
    ],
  )
  // A broken scene gets the starter
  assert.equal(out[2].scene.items[0].key, 's')
  assert.equal(out[0].look.ground, 'none')
  assert.equal(out[1].look.ground, 'solid')
  const many = Array.from({ length: 10 }, (_, i) => ({ ...d, id: `d${i}`, monitor: `M${i}` }))
  assert.equal(cleanScreens(many, known, starter, main).length, 1 + MAX_DISPLAYS)
  assert.deepEqual(
    cleanScreens('nope', known, starter, main).map((x) => x.id),
    ['overlay'],
  )
})

test('screens: a monitor serves one screen only', () => {
  const d = (id: string) => ({ id, kind: 'display', monitor: 'EDGE', scene: scene([]) })
  const out = cleanScreens([{ kind: 'overlay', monitor: 'EDGE', scene: scene([]) }, d('a'), d('b')], known, starter, main)
  assert.deepEqual(
    out.map((x) => x.monitor),
    ['EDGE', null, null],
  )
})

test('screens: the look is kept within bounds, allowing 0px borderless fullscreen and text scaling', () => {
  const [o] = cleanScreens(
    [
      {
        kind: 'overlay',
        look: {
          ground: 'odd',
          color: '#ABCDEF',
          veil: 300,
          opacity: -5,
          margin: 0,
          borderless: true,
          hideTitles: true,
          hideButtons: true,
          reduceFx: true,
          textScale: 130,
          numScale: 90,
          makerAccent: true,
        },
        scene: {
          cols: 48,
          rows: 27,
          gap: 6,
          skin: 'hud',
          items: [{ key: 'k1', id: 'speed', x: 0, y: 0, w: 6, h: 4, look: { title: false, frame: false, buttons: false, compact: true, fx: false } }],
        },
      },
    ],
    known,
    starter,
    main,
  )
  assert.deepEqual(o.scene.items[0].look, { title: false, frame: false, buttons: false, compact: true, fx: false })
  assert.deepEqual(o.look, {
    ...lookFor('overlay'),
    color: '#abcdef',
    veil: 80,
    opacity: 0,
    margin: 0,
    borderless: true,
    hideTitles: true,
    hideButtons: true,
    reduceFx: true,
    textScale: 130,
    numScale: 90,
    makerAccent: true,
  })
  assert.equal(marginOf(o), 0)
  assert.equal(marginOf({ ...o, look: { ...o.look, margin: 10 } }), 108)
  assert.deepEqual(innerOf(o), { w: 1920, h: 1080 })
})

test('screens: the settings of the versions before 1.0 are read as screens', () => {
  const raw = screensFrom({
    overlay: true,
    overlayScene: scene([P('o', 1, 1, 4, 4)]),
    displays: [{ id: 'edge', name: 'Xeneon', monitor: 'EDGE', w: 2560, h: 720, on: true, scene: scene([P('e', 0, 0, 4, 4)]) }],
  })
  const out = cleanScreens(raw, known, starter, main)
  assert.deepEqual(
    out.map((x) => [x.id, x.shown, x.monitor, x.scene.items[0].key]),
    [
      ['overlay', true, null, 'o'],
      ['edge', true, 'EDGE', 'e'],
    ],
  )
  // No overlay scene kept: the starter
  assert.equal(cleanScreens(screensFrom({}), known, starter, main)[0].scene.items[0].key, 's')
})

test('saved layouts are cleaned like scenes, and fit another screen', () => {
  const saves = cleanSaves([{ id: 'a1', name: '', w: 1920, h: 1080, at: 5, scene: scene([P('a', 24, 0, 24, 27)]) }, { id: 'a1' }], known)
  assert.equal(saves.length, 1)
  assert.equal(saves[0].name, 'a1')
  // From 16:9 to a 32:9 strip: same columns, fewer rows, the right half still the right half
  const strip = sceneFor(saves[0].scene, 2560, 720)
  assert.equal(strip.rows, rowsFor(48, 2560, 720))
  assert.deepEqual([strip.items[0].x, strip.items[0].w, strip.items[0].h], [24, 24, strip.rows])
})

test('custom screen tabs: add, rename, switch, auto-context, remove, and persist cleanly', () => {
  let [s] = cleanScreens([{ kind: 'overlay', scene: scene([P('a', 0, 0, 4, 4)]) }], known, starter, main)
  assert.equal(tabsOf(s).length, 1)
  assert.equal(activeTabOf(s).name, 'Main')

  s = renameTab(s, 'main', 'In a ship')
  s = setTabAuto(s, 'main', 'ship')
  s = addTab(s, 'Salvage', scene([P('b', 2, 2, 6, 4)]), undefined, 'salvage')
  s = addTab(s, 'On foot', scene([P('c', 4, 4, 6, 4)]), 'foot', 'foot')
  assert.deepEqual(
    tabsOf(s).map((t) => [t.id, t.name, t.auto]),
    [
      ['main', 'In a ship', 'ship'],
      ['salvage', 'Salvage', undefined],
      ['foot', 'On foot', 'foot'],
    ],
  )
  assert.equal(activeTabOf(s).id, 'foot')
  assert.equal(s.scene.items[0].key, 'c')

  s = selectTab(s, 'salvage')
  assert.equal(s.scene.items[0].key, 'b')
  s = withTabScene(s, scene([P('b2', 8, 8, 6, 4)]))
  assert.equal(tabsOf(s).find((t) => t.id === 'salvage')!.scene.items[0].key, 'b2')

  const [reloaded] = cleanScreens([s], known, starter, main)
  assert.equal(reloaded.activeTab, 'salvage')
  assert.equal(reloaded.tabs?.length, 3)
  assert.equal(reloaded.scene.items[0].key, 'b2')

  let pruned = removeTab(reloaded, 'salvage')
  assert.equal(tabsOf(pruned).length, 2)
  assert.equal(pruned.activeTab, 'foot')
  pruned = removeTab(pruned, 'foot')
  assert.equal(tabsOf(pruned).length, 1)
  assert.equal(tabsOf(removeTab(pruned, 'main')).length, 1)
  assert.ok(SCREEN_PRESETS.length >= 16)
  assert.ok(SCREEN_PRESETS.every((p) => p.w >= 320 && p.h >= 240))
})
