import type { When } from '../../lib/board'
import type { WidgetId } from './widgets/types'

// Widget, x, y, width, height, when it shows, then its text.
export type Layout = [WidgetId, number, number, number, number, When?, string?][]

// Drawn on 48 × 27 cells, then spread over the player's grid.
const HUD: Layout = [
  ['vitals', 0, 0, 7, 6],
  ['bodyHolo', 0, 6, 5, 9],
  ['heading', 16, 0, 16, 3],
  ['clock', 43, 0, 5, 3],
  ['shipHolo', 0, 16, 11, 11],
  ['shields', 11, 21, 6, 6],
  ['keys', 17, 22, 14, 5],
  ['tanks', 31, 21, 5, 6],
  ['throttle', 36, 21, 5, 6],
  ['speed', 41, 21, 7, 6],
]

const COCKPIT: Layout = [
  ['lights', 0, 0, 12, 3],
  ['heading', 12, 0, 24, 3],
  ['perf', 36, 0, 6, 3],
  ['clock', 42, 0, 6, 3],
  ['speed', 0, 3, 10, 10],
  ['throttle', 0, 13, 5, 7],
  ['g', 5, 13, 5, 7],
  ['altitude', 0, 20, 10, 7],
  ['shipHolo', 10, 3, 28, 17],
  ['power', 10, 20, 14, 3],
  ['quantum', 24, 20, 14, 3],
  ['keys', 10, 23, 28, 4],
  ['shields', 38, 3, 10, 9],
  ['hull', 38, 12, 5, 7],
  ['tanks', 43, 12, 5, 7],
  ['bodyHolo', 38, 19, 4, 8],
  ['vitals', 42, 19, 6, 8],
]

const PANEL: Layout = [
  ['alarm', 0, 0, 18, 4],
  ['whereami', 18, 0, 18, 4],
  ['clock', 36, 0, 12, 4],
  ['speed', 0, 4, 12, 12],
  ['altimeter', 12, 4, 12, 12],
  ['compass', 24, 4, 12, 12],
  ['shieldMap', 36, 4, 12, 12],
  ['drums', 0, 16, 12, 6],
  ['recorder', 0, 22, 12, 5],
  ['keys', 12, 16, 22, 6],
  ['lights', 12, 22, 22, 5],
  ['tanks', 34, 16, 7, 11],
  ['throttle', 41, 16, 7, 11],
]

const CONTROLS: Layout = [
  ['cautions', 0, 0, 16, 5],
  ['guide', 16, 0, 16, 8],
  ['destination', 32, 0, 16, 5],
  ['mfd', 0, 5, 16, 15],
  ['quad', 0, 20, 16, 7],
  ['shipHolo', 16, 8, 16, 11],
  ['switches', 16, 19, 16, 8],
  ['qdrive', 32, 5, 16, 7],
  ['fuelGauges', 32, 12, 16, 5],
  ['mode', 32, 17, 10, 4],
  ['readout', 32, 21, 10, 6],
  ['gearLever', 42, 17, 6, 10],
]

// For touch strips, 32:9 and wider. Drawn on 48 × 14.
export const STRIP: Layout = [
  ['speed', 0, 0, 6, 14],
  ['shipHolo', 6, 0, 10, 14],
  ['shields', 16, 0, 6, 14],
  ['heading', 22, 0, 12, 4],
  ['keys', 22, 4, 12, 10],
  ['tanks', 34, 0, 5, 14],
  ['vitals', 39, 0, 5, 14],
  ['clock', 44, 0, 4, 6],
  ['perf', 44, 6, 4, 8],
]

// For panels inside a PC case, 4:1 and wider: large figures and no keys. Drawn on 48 × 10.
export const PANEL_STRIP: Layout = [
  ['speed', 0, 0, 8, 10],
  ['throttle', 8, 0, 4, 10],
  ['heading', 12, 0, 14, 3],
  ['shipHolo', 12, 3, 14, 7],
  ['shieldMap', 26, 0, 8, 10],
  ['tanks', 34, 0, 4, 10],
  ['whereami', 0, 0, 13, 4, 'foot'],
  ['contract', 0, 4, 13, 6, 'foot'],
  ['bodyHolo', 13, 0, 6, 10, 'foot'],
  ['gear', 19, 0, 9, 10, 'foot'],
  ['cardio', 28, 0, 10, 5, 'foot'],
  ['readout', 28, 5, 10, 5, 'foot'],
  ['vitals', 38, 0, 5, 6],
  ['zone', 38, 6, 5, 4],
  ['clock', 43, 0, 5, 4],
  ['perf', 43, 4, 5, 3],
  ['alarm', 43, 7, 5, 3],
]

const MFD_QUAD: Layout = [
  ['basicsStrip', 0, 0, 36, 3],
  ['threatBanner', 36, 0, 12, 3],
  ['mfd', 0, 3, 12, 17, undefined, 'self'],
  ['mfd', 12, 3, 12, 17, undefined, 'power'],
  ['mfd', 24, 3, 12, 17, undefined, 'ifcs'],
  ['mfd', 36, 3, 12, 17, undefined, 'weapons'],
  ['shipWheel', 0, 20, 16, 7],
  ['starMap', 16, 20, 16, 7],
  ['contract', 32, 20, 16, 7],
]

const TACTICAL: Layout = [
  ['basicsStrip', 0, 0, 34, 3],
  ['threatBanner', 34, 0, 14, 3],
  ['shipHolo', 0, 3, 16, 12],
  ['starMap', 16, 3, 18, 12],
  ['contract', 34, 3, 14, 12],
  ['bodyHolo', 0, 15, 8, 12],
  ['gear', 8, 15, 10, 12],
  ['shipWheel', 18, 15, 10, 12],
  ['friends', 28, 15, 10, 12],
  ['serverHealth', 38, 15, 10, 6],
  ['eventLog', 38, 21, 10, 6],
]

const SHIP_DEFAULT: Layout = [
  ['basicsStrip', 0, 0, 36, 3, 'always'],
  ['threatBanner', 36, 0, 12, 3, 'always'],
  ['mfd', 0, 3, 12, 13, 'always', 'power'],
  ['shields', 0, 16, 12, 11, 'always'],
  ['shipHolo', 12, 3, 22, 15, 'always'],
  ['shipWheel', 12, 18, 14, 9, 'always'],
  ['tanks', 26, 18, 8, 9, 'always'],
  ['mfd', 34, 3, 14, 13, 'always', 'ifcs'],
  ['mfd', 34, 16, 14, 11, 'always', 'weapons'],
]

const MAP_PAGE: Layout = [
  ['whereami', 0, 0, 13, 4, 'always'],
  ['contract', 0, 4, 13, 8, 'always'],
  ['drops', 0, 12, 13, 6, 'always'],
  ['group', 0, 18, 13, 9, 'always'],
  ['starMap', 13, 0, 35, 21, 'always'],
  ['eventLog', 13, 21, 22, 6, 'always'],
  ['serverHealth', 35, 21, 13, 6, 'always'],
]

const GROUND: Layout = [
  ['groundStrip', 0, 0, 36, 3, 'always'],
  ['threatBanner', 36, 0, 12, 3, 'always'],
  ['groundSpeed', 0, 3, 13, 10, 'always'],
  ['groundArmor', 0, 13, 13, 7, 'always'],
  ['vitals', 0, 20, 13, 7, 'always'],
  ['shipHolo', 13, 3, 17, 13, 'always'],
  ['groundControls', 13, 16, 17, 11, 'always'],
  ['starMap', 30, 3, 18, 13, 'always'],
  ['groundMining', 30, 16, 18, 11, 'always'],
]

const FOOT: Layout = [
  ['whereami', 0, 0, 18, 4, 'always'],
  ['zone', 18, 0, 10, 4, 'always'],
  ['threatBanner', 28, 0, 14, 4, 'always'],
  ['clock', 42, 0, 6, 4, 'always'],
  ['bodyHolo', 0, 4, 11, 14, 'always'],
  ['gear', 11, 4, 15, 14, 'always'],
  ['vitals', 26, 4, 11, 7, 'always'],
  ['cardio', 26, 11, 11, 7, 'always'],
  ['env', 37, 4, 11, 7, 'always'],
  ['readout', 37, 11, 11, 7, 'always'],
  ['contract', 0, 18, 18, 9, 'always'],
  ['group', 18, 18, 14, 9, 'always'],
  ['friends', 32, 18, 16, 9, 'always'],
]

const SALVAGE: Layout = [
  ['threatBanner', 36, 0, 12, 3, 'always'],
  ['starMap', 32, 3, 16, 13, 'always'],
  ['contract', 32, 16, 16, 11, 'always'],
  ['basicsStrip', 0, 0, 36, 3, 'ship'],
  ['salvage', 0, 3, 16, 13, 'ship'],
  ['shipHolo', 16, 3, 16, 13, 'ship'],
  ['shipWheel', 0, 16, 16, 11, 'ship'],
  ['tanks', 16, 16, 8, 11, 'ship'],
  ['power', 24, 16, 8, 11, 'ship'],
  ['groundStrip', 0, 0, 36, 3, 'ground'],
  ['groundControls', 0, 3, 16, 13, 'ground'],
  ['shipHolo', 16, 3, 16, 13, 'ground'],
  ['groundSpeed', 0, 16, 16, 11, 'ground'],
  ['groundArmor', 16, 16, 16, 11, 'ground'],
  ['whereami', 0, 0, 22, 3, 'foot'],
  ['zone', 22, 0, 14, 3, 'foot'],
  ['gear', 0, 3, 16, 13, 'foot'],
  ['bodyHolo', 16, 3, 16, 13, 'foot'],
  ['vitals', 0, 16, 16, 11, 'foot'],
  ['env', 16, 16, 8, 11, 'foot'],
  ['cardio', 24, 16, 8, 11, 'foot'],
]

const MINING: Layout = [
  ['threatBanner', 36, 0, 12, 3, 'always'],
  ['refinery', 16, 15, 16, 12, 'always'],
  ['starMap', 32, 3, 16, 13, 'always'],
  ['env', 40, 16, 8, 11, 'always'],
  ['basicsStrip', 0, 0, 36, 3, 'ship'],
  ['mining', 0, 3, 16, 10, 'ship'],
  ['miningScan', 0, 13, 16, 14, 'ship'],
  ['shipHolo', 16, 3, 16, 12, 'ship'],
  ['tanks', 32, 16, 8, 11, 'ship'],
  ['groundStrip', 0, 0, 36, 3, 'ground'],
  ['groundControls', 0, 3, 16, 10, 'ground'],
  ['groundMining', 0, 13, 16, 14, 'ground'],
  ['shipHolo', 16, 3, 16, 12, 'ground'],
  ['groundSpeed', 32, 16, 8, 11, 'ground'],
  ['whereami', 0, 0, 22, 3, 'foot'],
  ['zone', 22, 0, 14, 3, 'foot'],
  ['gear', 0, 3, 16, 10, 'foot'],
  ['groundMining', 0, 13, 16, 14, 'foot'],
  ['bodyHolo', 16, 3, 16, 12, 'foot'],
  ['vitals', 32, 16, 8, 11, 'foot'],
]

const SOCIAL: Layout = [
  ['whereami', 0, 0, 16, 4, 'always'],
  ['zone', 16, 0, 10, 4, 'always'],
  ['serverHealth', 26, 0, 16, 4, 'always'],
  ['clock', 42, 0, 6, 4, 'always'],
  ['friends', 0, 4, 18, 14, 'always'],
  ['group', 18, 4, 14, 14, 'always'],
  ['shipWheel', 32, 4, 16, 14, 'always'],
  ['eventLog', 0, 18, 28, 9, 'always'],
  ['contract', 28, 18, 20, 9, 'always'],
]

const STATS: Layout = [
  ['session', 0, 0, 30, 8, 'always'],
  ['wallet', 30, 0, 18, 12, 'always'],
  ['ledger', 0, 8, 18, 19, 'always'],
  ['zone', 30, 12, 9, 15, 'always'],
  ['drops', 39, 12, 9, 15, 'always'],
  ['history', 18, 8, 12, 19, 'always'],
]

export type Template =
  'ship' | 'hud' | 'cockpit' | 'panel' | 'controls' | 'mfdQuad' | 'tactical' | 'map' | 'ground' | 'foot' | 'salvage' | 'mining' | 'social' | 'stats'

export const LAYOUTS: Record<Template, Layout> = {
  ship: SHIP_DEFAULT,
  hud: HUD,
  cockpit: COCKPIT,
  panel: PANEL,
  controls: CONTROLS,
  mfdQuad: MFD_QUAD,
  tactical: TACTICAL,
  map: MAP_PAGE,
  ground: GROUND,
  foot: FOOT,
  salvage: SALVAGE,
  mining: MINING,
  social: SOCIAL,
  stats: STATS,
}
