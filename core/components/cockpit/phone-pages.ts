// Drawn on 12 × 18 cells upright and 24 × 10 on its side, then spread over the device's own grid.
import { newKey, type Placed, type Skin } from '../../lib/board'
import { phoneGrid, turned, turnOf, type PhoneKind, type PhonePage } from '../../lib/phone'
import { regridScene, type Scene } from '../../lib/scene'
import type { GlyphName } from './glyphs'
import { settle, type Size } from './scenes'
import { minCells, renamed, type WidgetId } from './widgets'

type Layout = [WidgetId, number, number, number, number][]
type Side = { tall: Layout; wide: Layout }

const PAGES: Record<Exclude<PhoneKind, 'blank'>, Side> = {
  flight: {
    tall: [
      ['heading', 0, 0, 12, 3],
      ['speed', 0, 3, 7, 6],
      ['tanks', 7, 3, 5, 6],
      ['altitude', 0, 9, 6, 5],
      ['quantum', 6, 9, 6, 5],
      ['keys', 0, 14, 12, 4],
    ],
    wide: [
      ['speed', 0, 0, 7, 6],
      ['tanks', 0, 6, 7, 4],
      ['heading', 7, 0, 10, 3],
      ['quantum', 7, 3, 10, 4],
      ['keys', 7, 7, 10, 3],
      ['altitude', 17, 0, 7, 5],
      ['throttle', 17, 5, 7, 5],
    ],
  },
  combat: {
    tall: [
      ['shields', 0, 0, 8, 8],
      ['hull', 8, 0, 4, 4],
      ['countermeasures', 8, 4, 4, 4],
      ['weapons', 0, 8, 7, 6],
      ['lights', 7, 8, 5, 6],
      ['power', 0, 14, 12, 4],
    ],
    wide: [
      ['shields', 0, 0, 8, 10],
      ['weapons', 8, 0, 8, 6],
      ['power', 8, 6, 8, 4],
      ['hull', 16, 0, 4, 6],
      ['countermeasures', 20, 0, 4, 6],
      ['lights', 16, 6, 8, 4],
    ],
  },
  work: {
    tall: [
      ['mining', 0, 0, 12, 5],
      ['salvage', 0, 5, 12, 5],
      ['scanning', 0, 10, 12, 4],
      ['tanks', 0, 14, 6, 4],
      ['shields', 6, 14, 6, 4],
    ],
    wide: [
      ['mining', 0, 0, 12, 5],
      ['salvage', 0, 5, 12, 5],
      ['scanning', 12, 0, 12, 5],
      ['tanks', 12, 5, 6, 5],
      ['shields', 18, 5, 6, 5],
    ],
  },
  foot: {
    tall: [
      ['vitals', 0, 0, 8, 6],
      ['bodyHolo', 8, 0, 4, 6],
      ['gear', 0, 6, 12, 5],
      ['env', 0, 11, 6, 4],
      ['zone', 6, 11, 6, 4],
      ['perf', 0, 15, 7, 3],
      ['clock', 7, 15, 5, 3],
    ],
    wide: [
      ['vitals', 0, 0, 7, 10],
      ['bodyHolo', 7, 0, 4, 10],
      ['gear', 11, 0, 8, 6],
      ['env', 11, 6, 4, 4],
      ['perf', 15, 6, 4, 4],
      ['zone', 19, 0, 5, 5],
      ['clock', 19, 5, 5, 5],
    ],
  },
  group: {
    tall: [
      ['group', 0, 0, 12, 10],
      ['zone', 0, 10, 7, 4],
      ['clock', 7, 10, 5, 4],
      ['perf', 0, 14, 12, 4],
    ],
    wide: [
      ['group', 0, 0, 12, 10],
      ['zone', 12, 0, 6, 5],
      ['clock', 18, 0, 6, 5],
      ['perf', 12, 5, 12, 5],
    ],
  },
}

export const PAGE_NAME: Record<PhoneKind, string> = { flight: 'Flight', combat: 'Combat', work: 'Trades', foot: 'On foot', group: 'Group', blank: 'Page' }
export const PAGE_GLYPH: Record<PhoneKind, GlyphName> = {
  flight: 'g-speed',
  combat: 'g-crosshair',
  work: 'g-drill',
  foot: 'g-person',
  group: 'g-group',
  blank: 'g-mode',
}

// Pages are picked by hand, so they must not empty when the player leaves their seat.
const shownAlways = <T extends Placed>(it: T): T => (it.when ? it : { ...it, when: 'always' })

function starter(kind: PhoneKind, room: Size): Scene {
  const turn = turnOf(room)
  const [cols, rows] = turn === 'tall' ? [12, 18] : [24, 10]
  const list = kind === 'blank' ? [] : PAGES[kind][turn]
  const base: Scene = { cols, rows, gap: 6, skin: 'glass', items: list.map(([id, x, y, w, h]) => shownAlways({ key: newKey(), id, x, y, w, h })) }
  const g = phoneGrid(room)
  return settle(regridScene(base, g.cols, g.rows), room)
}

// The saved layout for this side, else the other side's turned, else the default.
export function pageScene(p: PhonePage, room: Size, skin?: Skin): Scene {
  const scene = laidPage(p, room)
  return skin && skin !== scene.skin ? { ...scene, skin } : scene
}

function laidPage(p: PhonePage, room: Size): Scene {
  const turn = turnOf(room)
  const own = p[turn]
  const g = phoneGrid(room)
  if (own) {
    const s = { ...own, items: own.items.map(renamed) }
    // The browser's bars can change the height by a few cells. The columns stay the same.
    return settle(s.cols === g.cols ? s : regridScene(s, g.cols, g.rows), room)
  }
  const other = p[turn === 'tall' ? 'wide' : 'tall']
  if (!other) return starter(p.kind, room)
  return turned({ ...other, items: other.items.map(renamed) }, g.cols, g.rows, (it) => minCells(it.id, room.w / g.cols, room.h / g.rows, other.gap))
}
