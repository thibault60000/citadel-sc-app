import { isLit, RADAR_CEILING, shipOf } from './telemetry-read'
import type { TelemetryView } from './telemetry-view'

export type AlarmId =
  'missile' | 'pullup' | 'sink' | 'hull' | 'health' | 'oxygen' | 'shields' | 'radiation' | 'proximity' | 'g' | 'fuel' | 'qfuel' | 'boost' | 'thirst' | 'hunger'

interface Alarm {
  id: AlarmId
  level: 'warn' | 'alert'
}

const RANK: AlarmId[] = [
  'missile',
  'pullup',
  'hull',
  'health',
  'oxygen',
  'shields',
  'sink',
  'proximity',
  'radiation',
  'g',
  'fuel',
  'qfuel',
  'thirst',
  'hunger',
  'boost',
]

// Below 10 m/s, a descent is a landing.
const FALL = 10
export function groundIn(radar: number, vsi: number): number | null {
  return vsi <= -FALL && radar > 0 && radar < RADAR_CEILING ? radar / -vsi : null
}

export function alarmsOf(v: TelemetryView): Alarm[] {
  const out: Alarm[] = []
  const low = (id: AlarmId, x: number | null | undefined, warn: number, alert: number) => {
    // A missing tank is sent as FLT_MAX.
    if (x === null || x === undefined || x > 1.0001 || x >= warn) return
    out.push({ id, level: x < alert ? 'alert' : 'warn' })
  }
  const ship = shipOf(v)
  if (ship) {
    const ins = ship.instruments
    if (isLit(ship.annunciators?.misl)) out.push({ id: 'missile', level: 'alert' })
    const left = ins && !ship.landed ? groundIn(ins.radarAltitude, ins.vsi) : null
    if (left !== null && left < 14) out.push(left < 6 ? { id: 'pullup', level: 'alert' } : { id: 'sink', level: 'warn' })
    low('hull', ship.hull, 0.5, 0.25)
    // Shields switched off are a choice, not an alarm.
    if (ship.power?.shield_generators !== false) low('shields', ship.shields?.level, 0.3, 0.1)
    if (isLit(ship.annunciators?.prox)) out.push({ id: 'proximity', level: 'warn' })
    if (ins?.g && ins.g.current >= 6) out.push({ id: 'g', level: ins.g.current >= 9 ? 'alert' : 'warn' })
    low('fuel', ins?.hydrogen, 0.25, 0.1)
    low('qfuel', ins?.quantum, 0.15, 0.05)
    if (ins?.boost.critical) out.push({ id: 'boost', level: 'warn' })
  }
  const vit = v.player?.vitals
  low('health', vit?.health?.ratio, 0.5, 0.25)
  low('oxygen', vit?.oxygen?.ratio, 0.5, 0.2)
  const rad = v.player?.env?.radiation ?? 0
  if (rad > 0) out.push({ id: 'radiation', level: rad >= 1 ? 'alert' : 'warn' })
  low('thirst', vit?.thirst?.ratio, 0.2, 0.08)
  low('hunger', vit?.hunger?.ratio, 0.2, 0.08)
  return out.sort((a, b) => Number(b.level === 'alert') - Number(a.level === 'alert') || RANK.indexOf(a.id) - RANK.indexOf(b.id))
}
