import { RADAR_CEILING, scaleFor, shipOf, wrap360, type TelemetryView } from '../../../lib/telemetry'
import { Bar, Column, Dial, lvOf, lvOfBad, Num, Stat } from '../dials'
import { Glyph } from '../glyphs'
import type { Room, WCtx } from './types'

export const insOf = (v: TelemetryView) => shipOf(v)?.instruments ?? null
export const pct = (c: WCtx, r: number | null | undefined) => (r === null || r === undefined ? '—' : c.f.num(Math.round(r * 100)))
const fuel = (x: number | null | undefined) => (x === null || x === undefined || x > 1.0001 ? null : Math.max(0, Math.min(1, x)))

export function Idle({ glyph }: { glyph: Parameters<typeof Glyph>[0]['name'] }) {
  return (
    <div className="wd-idle">
      <Glyph name={glyph} className="dk-ico" />
    </div>
  )
}

export function knownShip(c: WCtx, className: string | null | undefined) {
  const cls = className?.toLowerCase()
  return cls ? c.bundle?.ships?.find((x) => x.cls.toLowerCase() === cls) : undefined
}

// Null when the ship's data has no speeds.
function topSpeed(c: WCtx): { top: number; mark: number } | null {
  const ship = c.v.ship
  if (!ship?.className) return null
  const known = knownShip(c, ship.className)
  const mark = ship.masterMode === 'navigation' ? known?.nav : known?.scm
  if (!mark) return null
  return { top: Math.round(mark * 1.25), mark }
}

export function Speed({ c }: { c: WCtx }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-speed" />
  const top = topSpeed(c)
  const max = top?.top ?? scaleFor(ins.speed)
  return (
    <Dial
      glyph={ins.boost.engaged ? 'g-boost' : 'g-speed'}
      ratio={ins.speed / max}
      lv={ins.boost.engaged ? 'info' : 'ink'}
      value={c.f.num(ins.speed)}
      unit="m/s"
      mark={top ? top.mark / max : null}
    />
  )
}

export function Throttle({ c, room }: { c: WCtx; room: Room }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-boost" />
  const top = topSpeed(c)
  const thr = top ? Math.min(1, ins.speed / top.mark) : null
  const res = ins.boost.reserves
  const resLv = ins.boost.critical ? 'alert' : lvOf(res)
  return room.wide ? (
    <div className="wd-rows">
      <Bar glyph="g-speed" ratio={thr} lv="info" value={pct(c, thr)} unit="%" />
      <Bar glyph="g-boost" ratio={res} lv={resLv} value={pct(c, res)} unit="%" />
    </div>
  ) : (
    <div className="wd-cols">
      <Column glyph="g-speed" ratio={thr} lv="info" value={pct(c, thr)} />
      <Column glyph="g-boost" ratio={res} lv={resLv === 'ink' ? 'info' : resLv} value={pct(c, res)} />
    </div>
  )
}

export const pad3 = (n: number) => String(Math.round(n) % 360).padStart(3, '0')
export const CARDINAL: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }

export function Heading({ c, room }: { c: WCtx; room: Room }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-heading" />
  const h = wrap360(ins.heading)
  const span = room.tier === 'l' ? 120 : room.tier === 'm' ? 90 : 60
  const from = h - span / 2
  const ticks: { d: number; x: number; big: boolean }[] = []
  for (let d = Math.ceil(from / 5) * 5; d <= from + span; d += 5) ticks.push({ d: wrap360(d), x: ((d - from) / span) * 100, big: d % 30 === 0 })
  return (
    <div className="wd-heading">
      <Num value={pad3(h)} unit="°" />
      <div className="wd-tape" data-clip="">
        {ticks.map((x) => (
          <span key={`${x.d}-${x.x.toFixed(1)}`} className={x.big ? 'is-big' : undefined} style={{ left: `${x.x}%` }}>
            {x.big && <b>{CARDINAL[x.d] ?? pad3(x.d).slice(0, 2)}</b>}
          </span>
        ))}
        <i className="wd-tape-mark" />
      </div>
    </div>
  )
}

export function Altitude({ c, room }: { c: WCtx; room: Room }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-altitude" />
  const [alt, unit] = ins.altitude === null ? ['—', 'm'] : c.f.dist(ins.altitude)
  const radar = ins.radarAltitude > 0 && ins.radarAltitude < RADAR_CEILING ? c.f.dist(ins.radarAltitude) : null
  const vsi = <Column glyph="g-vsi" center ratio={ins.vsi / 50} lv={ins.vsi < -20 ? 'warn' : 'info'} value={c.f.num(ins.vsi, Math.abs(ins.vsi) < 10 ? 1 : 0)} />
  return (
    <div className="wd-split">
      <div className="wd-split-side">{vsi}</div>
      <div className="wd-rows">
        <Stat glyph="g-altitude" value={alt} unit={unit} />
        {room.tier !== 's' && radar && <Stat glyph="g-landed" value={radar[0]} unit={radar[1]} lv={ins.radarAltitude < 50 ? 'warn' : 'ink'} />}
      </div>
    </div>
  )
}

export function GForce({ c }: { c: WCtx }) {
  const ins = insOf(c.v)
  const g = ins?.g
  if (!ins || !g) return <Idle glyph="g-g" />
  const top = Math.max(5, Math.ceil(g.max))
  return <Dial glyph="g-g" ratio={g.current / top} lv={lvOfBad(g.current, 6, 9)} value={c.f.num(g.current, 1)} unit="g" mark={g.max / top} />
}

export function Tanks({ c, room }: { c: WCtx; room: Room }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-fuel" />
  const h = fuel(ins.hydrogen)
  const q = fuel(ins.quantum)
  return room.wide ? (
    <div className="wd-rows">
      <Bar glyph="g-fuel" ratio={h} value={pct(c, h)} unit="%" />
      <Bar glyph="g-quantum" ratio={q} value={pct(c, q)} unit="%" />
    </div>
  ) : (
    <div className="wd-cols">
      <Column glyph="g-fuel" ratio={h} value={pct(c, h)} />
      <Column glyph="g-quantum" ratio={q} value={pct(c, q)} />
    </div>
  )
}

const longest = new Map<string, number>()
export function Quantum({ c, room }: { c: WCtx; room: Room }) {
  const q = c.v.aboard ? c.v.ship?.quantum : null
  if (!q) return <Idle glyph="g-quantum" />
  if (q.state === 'traveling') {
    const key = q.destination ?? '?'
    const most = Math.max(longest.get(key) ?? 0, q.eta ?? 0)
    longest.set(key, most)
    const done = q.eta !== null && most > 0 ? 1 - q.eta / most : null
    const dist = q.distance !== null ? c.f.dist(q.distance) : null
    return (
      <div className="wd-rows">
        <Stat glyph="g-quantum" value={q.eta !== null ? c.f.dur(q.eta) : '—'} lv="info" />
        {room.tier !== 's' && <Bar ratio={done} lv="info" value={dist ? dist[0] : '—'} unit={dist?.[1]} />}
        {room.tier === 'l' && q.destination && <p className="wd-name">{q.destination}</p>}
      </div>
    )
  }
  const spool = q.state === 'spooling' || q.spool > 0
  return <Dial glyph="g-quantum" ratio={spool ? q.spool : q.calibration} lv={spool ? 'info' : 'off'} value={pct(c, spool ? q.spool : q.calibration)} unit="%" />
}
