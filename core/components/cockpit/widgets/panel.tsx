import { useEffect, useState } from 'react'
import { SHIP_FUNCTIONS, type Light } from '../../../lib/telemetry'
import { alarmsOf } from '../../../lib/alarm'
import { Bar, LV, type Lv } from '../dials'
import type { ShipKey } from '../link'
import { Fit, type FitItem } from './fit'
import { Idle, pct } from './flight'
import type { Room, WCtx } from './types'

interface Control {
  // Null when the ship does not say.
  on: boolean | null
  press?: () => void
  pending: boolean
  late: boolean
}

function controlOf(c: WCtx, id: string): Control {
  const k: ShipKey | undefined = c.keys.find((x) => x.fn.id === id)
  return {
    on: SHIP_FUNCTIONS.find((f) => f.id === id)?.read(c.v) ?? null,
    press: c.commands && k?.ready ? k.press : undefined,
    pending: !!k?.pending,
    late: !!k?.late,
  }
}

const stateOf = (x: Control) => `${x.on === null ? 'is-none' : x.on ? 'is-on' : 'is-off'}${x.pending ? ' is-pending' : ''}${x.late ? ' is-late' : ''}`

const ROCKERS: [string, string][] = [
  ['power', 'Ship'],
  ['engines', 'Thrusters'],
  ['shields', 'Shields'],
  ['weapons', 'Weapons'],
  ['lights', 'Headlights'],
  ['gsafe', 'G-Safe'],
]

export function Switches({ c, room }: { c: WCtx; room: Room }) {
  if (!c.v.aboard) return <Idle glyph="g-power" />
  const items = ROCKERS.flatMap(([id, name], i): FitItem[] => {
    const x = controlOf(c, id)
    if (x.on === null) return []
    const word = c.t(name)
    return [
      {
        key: id,
        rank: -i,
        node: (
          <button type="button" className={`sw ${stateOf(x)}`} aria-pressed={x.on} aria-label={word} title={word} disabled={!x.press} onClick={x.press}>
            <span className="sw-rock" aria-hidden="true">
              <i />
              <b />
            </span>
            <span className="sw-name">{word}</span>
          </button>
        ),
      },
    ]
  })
  if (!items.length) return <Idle glyph="g-power" />
  return <Fit cell={room.tier === 's' ? [40, 62] : [56, 84]} gap={6} items={items} />
}

const GEAR: Record<string, [string, Lv]> = {
  deployed: ['Deployed', 'good'],
  deploying: ['Moving', 'warn'],
  retracting: ['Moving', 'warn'],
  retracted: ['Up', 'off'],
}

export function GearLever({ c }: { c: WCtx }) {
  const gear = c.v.aboard ? c.v.ship?.gear : undefined
  const x = controlOf(c, 'gear')
  if (!gear || !GEAR[gear]) return <Idle glyph="g-gear" />
  const [name, lv] = GEAR[gear]
  const word = c.t(name)
  const label = `${c.t('Gear')} : ${word}`
  return (
    <button
      type="button"
      className={`lv ${stateOf(x)}${lv === 'warn' ? ' is-moving' : ''}`}
      style={{ '--lv': LV[lv] }}
      aria-pressed={!!x.on}
      aria-label={label}
      title={label}
      disabled={!x.press}
      onClick={x.press}
    >
      <svg viewBox="0 0 100 120" aria-hidden="true">
        <rect className="lv-slot" x="24" y="8" width="12" height="104" rx="6" />
        <g className="lv-arm">
          <path className="lv-rod" d="M27 26h6v14h-6z" />
          <rect className="lv-grip" x="10" y="8" width="40" height="20" rx="10" />
          <path className="lv-stripe" d="M17 28l8-20h7l-8 20zM31 28l8-20h7l-8 20z" />
        </g>
        {[
          [76, 34],
          [66, 62],
          [86, 62],
        ].map(([cx, cy]) => (
          <circle key={`${cx}`} className="lv-lamp" cx={cx} cy={cy} r="8" />
        ))}
        <path className="lv-plane" d="M76 82l3 9 13 8v3l-13-3v6l4 4h-14l4-4v-6l-13 3v-3l13-8z" />
      </svg>
      <span className="lv-word">{word}</span>
    </button>
  )
}

export function Mode({ c, room }: { c: WCtx; room: Room }) {
  if (!c.v.aboard) return <Idle glyph="g-mode" />
  const x = controlOf(c, 'nav')
  if (x.on === null) return <Idle glyph="g-mode" />
  const half = (nav: boolean, code: string, hint: string) => {
    const lit = x.on === nav
    return (
      <button type="button" className={`md${lit ? ' is-lit' : ''}`} aria-pressed={lit} title={hint} disabled={lit || !x.press} onClick={x.press}>
        <strong>{code}</strong>
        {room.tier !== 's' && <small>{hint}</small>}
      </button>
    )
  }
  return (
    <div className={`md-pair ${room.tall ? 'is-tall' : ''} ${stateOf(x)}`}>
      {half(false, 'SCM', c.t('Combat'))}
      {half(true, 'NAV', c.t('Cruise'))}
    </div>
  )
}

const DRIVE: Record<string, [string, Lv]> = {
  off: ['Off', 'off'],
  idle: ['Standby', 'ink'],
  spooling: ['Spooling', 'warn'],
  aligning: ['Aligning', 'warn'],
  traveling: ['Jumping', 'info'],
  cooldown: ['Cooling down', 'warn'],
}
// Seconds the guard stays up without a press.
const GUARD_S = 5

export function QDrive({ c, room }: { c: WCtx; room: Room }) {
  const q = c.v.aboard ? c.v.ship?.quantum : null
  const x = controlOf(c, 'qdrive')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const shut = setTimeout(() => setOpen(false), GUARD_S * 1000)
    return () => clearTimeout(shut)
  }, [open])
  if (!q) return <Idle glyph="g-quantum" />
  const [name, lv] = DRIVE[q.state] ?? ['Standby', 'ink']
  const word = c.t(name)
  const press = () => {
    if (open) x.press?.()
    setOpen(!open)
  }
  const spool = c.v.ship?.spooled ? 1 : q.spool
  return (
    <div className="qd">
      <div className="qd-side">
        <p className="qd-state" style={{ '--lv': LV[lv], '--len': Math.max(7, word.length) }}>
          {word}
        </p>
        <Bar glyph="g-power" ratio={spool} lv={spool >= 1 ? 'good' : 'info'} value={pct(c, spool)} unit={room.tier === 's' ? undefined : '%'} />
        <Bar
          glyph="g-crosshair"
          ratio={q.calibration}
          lv={q.calibration >= 1 ? 'good' : 'info'}
          value={pct(c, q.calibration)}
          unit={room.tier === 's' ? undefined : '%'}
        />
      </div>
      <button
        type="button"
        className={`qd-guard ${stateOf(x)}${open ? ' is-open' : ''}`}
        aria-pressed={!!x.on}
        title={open ? c.t('Toggle the quantum drive') : c.t('Lift the guard')}
        aria-label={open ? c.t('Toggle the quantum drive') : c.t('Lift the guard')}
        disabled={!x.press && !open}
        onClick={press}
      >
        <svg viewBox="0 0 60 100" aria-hidden="true">
          <rect className="qd-plate" x="6" y="10" width="48" height="84" rx="4" />
          <circle className="qd-nut" cx="30" cy="56" r="12" />
          <path className="qd-stick" d="M26 56l1-26h6l1 26z" />
          <g className="qd-cover">
            <path className="qd-red" d="M10 26h40v56l-6 6H16l-6-6z" />
            <path className="qd-shine" d="M16 32h28M22 74h16" />
          </g>
        </svg>
      </button>
    </div>
  )
}

const lampOf = (l: Light | undefined): Lv => (!l || l === 'off' || l === 'unknown' || l === 'nominal' ? 'off' : l.startsWith('major') ? 'alert' : 'warn')

export function Cautions({ c, room }: { c: WCtx; room: Room }) {
  const ship = c.v.aboard ? c.v.ship : null
  if (!ship) return <Idle glyph="g-alert" />
  const alarms = new Map(alarmsOf(c.v).map((a) => [a.id, a.level]))
  const cms = c.v.weapons?.countermeasures
  const count = (type: string) => cms?.find((x) => x.type === type)?.amount
  const lamps: [string, string, Lv, number?][] = [
    ['missile', 'Missile', alarms.get('missile') ?? lampOf(ship.annunciators?.misl)],
    ['prox', 'Obstacle', alarms.get('proximity') ?? 'off'],
    ['hull', 'Hull', alarms.get('hull') ?? 'off'],
    ['shields', 'Shields', alarms.get('shields') ?? 'off'],
    ['fuel', 'Fuel', alarms.get('fuel') ?? alarms.get('qfuel') ?? 'off'],
    ['gear', 'Gear', ship.gear === 'deployed' ? 'good' : ship.gear === 'deploying' || ship.gear === 'retracting' ? 'warn' : 'off'],
    ['landed', 'Landed', ship.landed ? 'good' : 'off'],
    ['peace', 'Armistice', c.v.player?.location?.armistice ? 'info' : 'off'],
  ]
  for (const [id, name] of [
    ['decoy', 'Decoys'],
    ['noise', 'Noise'],
  ]) {
    const n = count(id)
    if (n !== undefined) lamps.push([id, name, n === 0 ? 'alert' : n < 5 ? 'warn' : 'good', n])
  }
  return (
    <Fit
      cell={room.tier === 's' ? [54, 22] : [74, 32]}
      gap={4}
      items={lamps.map(([id, name, lv, n], i) => {
        const word = c.t(name)
        return {
          key: id,
          rank: (lv === 'alert' ? 40 : lv === 'warn' ? 20 : lv === 'off' ? 0 : 10) - i * 0.1,
          node: (
            <div
              className={`ca${lv === 'off' ? '' : ' is-lit'}${lv === 'alert' ? ' is-alert' : ''}`}
              style={{ '--lv': LV[lv], '--len': Math.max(6, word.length + (n === undefined ? 0 : 3)) }}
            >
              <span>{word}</span>
              {n !== undefined && <b>{c.f.num(Math.min(n, 999))}</b>}
            </div>
          ),
        }
      })}
    />
  )
}
