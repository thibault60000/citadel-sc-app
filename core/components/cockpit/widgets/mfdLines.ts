import { altitudeOf, shipOf, wrap360 } from '../../../lib/telemetry'
import { lvOf, lvOfBad } from '../dials'
import { pct } from './flight'
import type { Line } from './guides'
import type { MfdPage } from './mfd'
import type { WCtx } from './types'

const FACES = ['Front', 'Rear', 'Port', 'Starboard', 'Top', 'Bottom']

function modeText(mode: string | null): string | null {
  if (mode === 'navigation') return 'NAV'
  return mode === 'scm' ? 'SCM' : null
}

export function linesOf(c: WCtx, page: MfdPage): Line[] {
  const { t, f } = c
  const ship = shipOf(c.v)
  const ins = ship?.instruments
  const p = c.v.player
  const out: Line[] = []
  const add = (key: string, name: string, value: string | null | undefined, unit?: string, lv?: Line['lv']) =>
    value && out.push({ key, name: t(name), value, unit, lv })
  const share = (key: string, name: string, x: number | null | undefined, warn = 0.25, alert = 0.1) => {
    if (x !== null && x !== undefined && x <= 1.0001) add(key, name, pct(c, x), '%', lvOf(x, warn, alert))
  }
  const far = (key: string, name: string, m: number | null | undefined) => m !== null && m !== undefined && add(key, name, ...f.dist(m))

  if (page === 'flight' && ins) {
    add('speed', 'Speed', f.num(ins.speed), 'm/s')
    far('alt', 'Altitude', altitudeOf(ins))
    add('vsi', 'V/S', f.num(ins.vsi, 1), 'm/s')
    add('hdg', 'Heading', f.num(wrap360(ins.heading)), '°')
    if (ins.g) add('g', 'Acceleration', f.num(ins.g.current, 1), 'G', lvOfBad(ins.g.current, 6, 9))
    share('boost', 'Boost', ins.boost.reserves)
  }
  if (page === 'nav' && ship) {
    add('mode', 'Mode', modeText(ship.masterMode), undefined, 'info')
    add('to', 'Destination', ship.quantum?.destination ?? c.party?.navTarget ?? null)
    far('dist', 'Distance', ship.quantum?.distance)
    if (ship.quantum && ship.quantum.eta !== null) add('eta', 'Arrival', f.dur(ship.quantum.eta), undefined, 'info')
    share('h2', 'Hydrogen', ins?.hydrogen)
    share('qt', 'Quantum', ins?.quantum, 0.15, 0.05)
  }
  if (page === 'shields' && ship?.shields) {
    share('total', 'Total', ship.shields.level)
    ship.shields.faces.forEach((lv, i) => share(`f${i}`, FACES[i] ?? `Face ${i + 1}`, lv))
  }
  if (page === 'pilot' && p) {
    share('health', 'Health', p.vitals?.health?.ratio, 0.5, 0.25)
    share('o2', 'Oxygen', p.vitals?.oxygen?.ratio, 0.5, 0.2)
    if (p.vitals?.heartRate) add('bpm', 'Heart', f.num(p.vitals.heartRate), 'bpm')
    share('thirst', 'Thirsty', p.vitals?.thirst?.ratio, 0.3, 0.1)
    share('hunger', 'Hungry', p.vitals?.hunger?.ratio, 0.3, 0.1)
    add('place', 'Place', p.location?.path.at(-1))
    add('crime', 'CrimeStat', String(p.crimeStat), undefined, p.crimeStat ? 'alert' : 'good')
  }
  return out
}
