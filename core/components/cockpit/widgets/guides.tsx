import { alarmsOf } from '../../../lib/alarm'
import { altitudeOf, wrap360 } from '../../../lib/telemetry'
import { LV, lvOf, lvOfBad, Stat, type Lv } from '../dials'
import { Glyph, type GlyphName } from '../glyphs'
import { useUnwound } from './analog'
import { Fit, type FitItem } from './fit'
import { CARDINAL, Idle, insOf, pad3, pct } from './flight'
import type { Room, WCtx } from './types'

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5)

export function Guide({ c, room }: { c: WCtx; room: Room }) {
  const ins = insOf(c.v)
  const turn = useUnwound(ins?.heading ?? 0)
  if (!ins) return <Idle glyph="g-heading" />
  const fall = alarmsOf(c.v).find((a) => a.id === 'pullup' || a.id === 'sink')
  const word = fall && c.t(fall.id === 'pullup' ? 'Pull up!' : 'Sinking fast')
  const alt = altitudeOf(ins)
  const [far, unit] = alt === null ? ['—', 'm'] : c.f.dist(alt)
  const label = `${pad3(wrap360(ins.heading))}°`
  return (
    <div className={`gd${room.tier === 's' ? '' : ' has-figs'}`}>
      <svg viewBox="0 0 240 84" role="img" aria-label={label}>
        <path className="gd-arc" d="M8 53A300 300 0 0 1 232 53" />
        <g className="gd-card" style={{ transform: `rotate(${(-turn).toFixed(2)}deg)` }}>
          {TICKS.map((d) => (
            <g key={d} transform={`rotate(${d} 120 330)`}>
              <path className={`gd-tick${d % 10 ? '' : ' is-big'}`} d={d % 10 ? 'M120 31v7' : 'M120 31v11'} />
              {d % 10 === 0 && (
                <text className={`gd-num${CARDINAL[d] ? ' is-main' : ''}`} x="120" y="56">
                  {CARDINAL[d] ?? d}
                </text>
              )}
            </g>
          ))}
        </g>
        <path className="gd-mark" d="M120 32l-6-8h12z" />
        <rect className="an-slot" x="97" y="2" width="46" height="21" />
        <text className="gd-read" x="120" y="18">
          {label}
        </text>
      </svg>
      {(room.tier !== 's' || word) && (
        <div className="gd-foot">
          {word ? (
            <strong className={`gd-warn${fall.level === 'alert' ? ' is-alert' : ''}`} style={{ '--lv': LV[fall.level], '--len': word.length }} role="status">
              {word}
            </strong>
          ) : (
            <>
              <Stat glyph="g-speed" value={c.f.num(ins.speed)} unit="m/s" />
              <Stat glyph="g-altitude" value={far} unit={unit} />
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function Destination({ c, room }: { c: WCtx; room: Room }) {
  const q = c.v.aboard ? c.v.ship?.quantum : null
  if (!q?.destination) return <Idle glyph="g-pin" />
  const dist = q.distance === null ? null : c.f.dist(q.distance)
  const figs = room.h >= 60 && (dist || q.eta !== null)
  return (
    <div className={`de${figs ? ' has-figs' : ''}`}>
      <strong style={{ '--len': Math.max(6, Math.min(20, q.destination.length)) }}>
        <Glyph name="g-pin" className="dk-ico" />
        <span>{q.destination}</span>
      </strong>
      {figs && (
        <div className="de-figs">
          {dist && <Stat glyph="g-nav" value={dist[0]} unit={dist[1]} />}
          {q.eta !== null && <Stat glyph="g-clock" value={c.f.dur(q.eta)} lv="info" />}
        </div>
      )}
    </div>
  )
}

const on = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${(100 + r * Math.cos(a)).toFixed(1)} ${(118 + r * Math.sin(a)).toFixed(1)}`
}
const SWEEP = 48
const scale = (from: number, to: number) => `M${on(-SWEEP + from * 2 * SWEEP, 92)}A92 92 0 0 1 ${on(-SWEEP + to * 2 * SWEEP, 92)}`

export function FuelGauges({ c }: { c: WCtx }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-fuel" />
  // A missing tank is sent as FLT_MAX.
  const tanks: [string, GlyphName, number | null, number][] = [
    ['h2', 'g-fuel', ins.hydrogen, 0.25],
    ['qt', 'g-quantum', ins.quantum, 0.15],
    ['boost', 'g-boost', ins.boost.reserves, 0.2],
  ]
  const items = tanks.flatMap(([key, glyph, x, warn], i): FitItem[] => {
    if (x === null || x > 1.0001) return []
    const level = Math.max(0, Math.min(1, x))
    const low = level < warn
    return [
      {
        key,
        rank: (low ? 10 : 0) - i,
        node: (
          <svg className={`fg${low ? ' is-low' : ''}`} viewBox="0 0 200 92" role="img" aria-label={`${pct(c, level)} %`}>
            <path className="fg-face" d="M10 6h180v80H10z" />
            <path className="fg-scale" d={scale(0, 1)} />
            <path className="fg-red" d={scale(0, warn)} />
            {[0, 0.25, 0.5, 0.75, 1].map((k) => (
              <path key={k} className="fg-tick" d={`M${on(-SWEEP + k * 2 * SWEEP, 98)}L${on(-SWEEP + k * 2 * SWEEP, k % 0.5 ? 86 : 80)}`} />
            ))}
            <text className="fg-end" x="24" y="78">
              E
            </text>
            <text className="fg-end" x="176" y="78">
              F
            </text>
            <use className="fg-ico" href={`#${glyph}`} x="90" y="44" width="20" height="20" />
            <g className="fg-hand" style={{ transform: `rotate(${(-SWEEP + level * 2 * SWEEP).toFixed(1)}deg)` }}>
              <path d="M98 86l1-60 1-3 1 3 1 60z" />
            </g>
            <circle className="fg-lamp" cx="100" cy="80" r="6" />
          </svg>
        ),
      },
    ]
  })
  return <Fit cell={[84, 38]} gap={6} items={items} />
}

const STEPS = 20

export function Quad({ c, room }: { c: WCtx; room: Room }) {
  const vit = c.v.player?.vitals
  if (!vit) return <Idle glyph="g-heart" />
  const all: [string, GlyphName, string, number | null | undefined, number, number][] = [
    ['health', 'g-heart', 'Health', vit.health?.ratio, 0.5, 0.25],
    ['o2', 'g-o2', 'Oxygen', vit.oxygen?.ratio, 0.5, 0.2],
    ['hunger', 'g-food', 'Hungry', vit.hunger?.ratio, 0.3, 0.1],
    ['thirst', 'g-drink', 'Thirsty', vit.thirst?.ratio, 0.3, 0.1],
  ]
  const items = all.flatMap(([key, glyph, name, x, warn, alert], i): FitItem[] => {
    if (x === null || x === undefined) return []
    const lv = lvOf(x, warn, alert)
    const lit = Math.ceil(Math.max(0, Math.min(1, x)) * STEPS)
    return [
      {
        key,
        rank: (lv === 'ink' ? 0 : 10) - i,
        node: (
          <div className="qg" style={{ '--lv': lv === 'ink' ? `var(--ring-${i + 1})` : LV[lv] }}>
            <svg viewBox="0 0 100 100" role="img" aria-label={`${c.t(name)} : ${pct(c, x)} %`}>
              {Array.from({ length: STEPS }, (_, n) => (
                <path
                  key={n}
                  className={`qg-step${n < lit ? ' is-on' : ''}`}
                  d="M46.6 4h6.8l-1 12h-4.8z"
                  transform={`rotate(${-140 + (n * 280) / (STEPS - 1)} 50 50)`}
                />
              ))}
              <use className="qg-ico" href={`#${glyph}`} x="35" y="27" width="30" height="30" />
              <text className="qg-num" x="50" y="80">
                {pct(c, x)}
              </text>
            </svg>
            {room.tier !== 's' && <span>{c.t(name)}</span>}
          </div>
        ),
      },
    ]
  })
  if (!items.length) return <Idle glyph="g-heart" />
  return <Fit cell={room.tier === 's' ? [48, 48] : [72, 84]} gap={6} items={items} />
}

export interface Line {
  key: string
  name: string
  value: string
  unit?: string
  lv?: Lv
}

export function Lines({ lines }: { lines: Line[] }) {
  return (
    <Fit
      className="ro"
      cell={[132, 19]}
      gap={3}
      items={lines.map((x, i) => ({
        key: x.key,
        rank: (x.lv === 'alert' ? 40 : x.lv === 'warn' ? 20 : 0) - i,
        node: (
          <p className="ro-line" style={{ '--lv': LV[x.lv ?? 'ink'] }}>
            <span>{x.name}</span>
            <i aria-hidden="true" />
            <b>
              {x.value}
              {x.unit && <small> {x.unit}</small>}
            </b>
          </p>
        ),
      }))}
    />
  )
}

export function Readout({ c }: { c: WCtx }) {
  const p = c.v.player
  const env = p?.env
  const vit = p?.vitals
  if (!env && !vit) return <Idle glyph="g-air" />
  const lines: Line[] = []
  if (env) {
    const bad = env.temperature < -60 || env.temperature > 70
    lines.push(
      { key: 'air', name: c.t('Air'), value: env.breathable ? c.t('Breathable') : c.t('Toxic'), lv: env.breathable ? 'good' : 'warn' },
      { key: 'out', name: c.t('Outside'), value: c.f.num(env.temperature), unit: '°C', lv: bad ? 'alert' : 'ink' },
      { key: 'rad', name: c.t('Radiation'), value: c.f.num(env.radiation, 2), lv: lvOfBad(env.radiation, 0.0001, 1) },
    )
  }
  if (vit) {
    lines.push(
      { key: 'grav', name: c.t('Gravity'), value: c.f.num(vit.gravity, 2), unit: 'g' },
      { key: 'press', name: c.t('Pressure'), value: c.f.num(vit.pressure, 2), unit: 'atm' },
    )
    const body = vit.bodyTemp?.current
    if (body) lines.push({ key: 'body', name: c.t('Body'), value: c.f.num(body, 1), unit: '°C', lv: body < 35 || body > 38.5 ? 'warn' : 'ink' })
  }
  return <Lines lines={lines} />
}
