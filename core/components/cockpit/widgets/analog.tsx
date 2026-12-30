import { useEffect, useRef } from 'react'
import { altitudeOf, RADAR_CEILING, wrap360 } from '../../../lib/telemetry'
import { LV } from '../dials'
import { Glyph, type GlyphName } from '../glyphs'
import { Fit } from './fit'
import { CARDINAL, Idle, insOf, pad3 } from './flight'
import { useHistory } from './session'
import type { Room, WCtx } from './types'

const turn = (deg: number) => ({ transform: `rotate(${deg.toFixed(1)}deg)` })
const ROSE: [number, string][] = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((d) => [d, CARDINAL[d] ?? String(d / 10)])

// Goes past 360 instead of back to 0, so the card turns the short way.
export function useUnwound(deg: number): number {
  const last = useRef(deg)
  const next = last.current + ((((deg - last.current) % 360) + 540) % 360) - 180
  useEffect(() => {
    last.current = next
  })
  return next
}

export function Compass({ c }: { c: WCtx }) {
  const ins = insOf(c.v)
  const card = useUnwound(ins?.heading ?? 0)
  if (!ins) return <Idle glyph="g-heading" />
  return (
    <svg className="an" viewBox="0 0 120 120" role="img" aria-label={`${pad3(wrap360(ins.heading))}°`}>
      <circle className="an-face" cx="60" cy="60" r="56" />
      <g className="an-turn" style={turn(-card)}>
        <circle className="an-ticks" cx="60" cy="60" r="51" pathLength={360} strokeDasharray="0.8 4.2" strokeDashoffset={0.4} />
        <circle className="an-ticks is-big" cx="60" cy="60" r="50" pathLength={360} strokeDasharray="1.6 28.4" strokeDashoffset={0.8} />
        {ROSE.map(([d, name]) => (
          <text key={d} className={`an-num${d % 90 ? '' : ' is-big'}${d ? '' : ' is-north'}`} x="60" y="25" transform={`rotate(${d} 60 60)`}>
            {name}
          </text>
        ))}
      </g>
      <path className="an-plane" transform="translate(10.2 7.8) scale(.83)" d="M60 34l3 14 15 12v4l-15-4-1 10 6 5v3l-8-2-8 2v-3l6-5-1-10-15 4v-4l15-12z" />
      <path className="an-index" d="M60 13l-4.5-9h9z" />
      <rect className="an-slot" x="43" y="74" width="34" height="14" />
      <text className="an-read" x="60" y="85.2">
        {pad3(wrap360(ins.heading))}
      </text>
    </svg>
  )
}

export function Altimeter({ c }: { c: WCtx }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-altitude" />
  const near = ins.radarAltitude > 0 && ins.radarAltitude < RADAR_CEILING
  const alt = ins.altitude ?? (near ? ins.radarAltitude : null)
  const [num, unit] = alt === null ? ['—', 'm'] : c.f.dist(alt)
  // Any higher, the hands would only spin.
  const hands = alt !== null && Math.abs(alt) < 100000 ? alt : 0
  const low = near && !c.v.ship?.landed && ins.radarAltitude < 50
  return (
    <svg className="an" viewBox="0 0 120 120" role="img" aria-label={`${num} ${unit}`}>
      <circle className="an-face" cx="60" cy="60" r="56" />
      <circle className="an-ticks" cx="60" cy="60" r="51" pathLength={100} strokeDasharray="0.25 1.75" strokeDashoffset={0.125} transform="rotate(-90 60 60)" />
      <circle
        className="an-ticks is-big"
        cx="60"
        cy="60"
        r="50"
        pathLength={100}
        strokeDasharray="0.6 9.4"
        strokeDashoffset={0.3}
        transform="rotate(-90 60 60)"
      />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i * 36 * Math.PI) / 180
        return (
          <text key={i} className="an-num is-big" x={60 + 37 * Math.sin(a)} y={60 - 37 * Math.cos(a) + 4}>
            {i}
          </text>
        )
      })}
      {low && <circle className="an-lamp" cx="60" cy="42" r="4" style={{ fill: LV.warn }} />}
      <g className="an-hand is-short" style={turn((hands / 10000) * 360)}>
        <path d="M57 66l-1-22 4-9 4 9-1 22z" />
      </g>
      <g className="an-hand" style={turn((hands / 1000) * 360)}>
        <path d="M58.6 70l.4-54 1-4 1 4 .4 54z" />
      </g>
      <rect className="an-slot" x="38" y="66" width="44" height="14" />
      <text className="an-read" x="60" y="77.2" textLength={num.length + unit.length > 7 ? 39 : undefined} lengthAdjust="spacingAndGlyphs">
        {num} {unit}
      </text>
      <circle className="an-hub" cx="60" cy="60" r="4.5" />
    </svg>
  )
}

// Shows all nines past the last digit.
function Reel({ value, digits }: { value: number; digits: number }) {
  const text = String(Math.min(10 ** digits - 1, Math.abs(Math.round(value)))).padStart(digits, '0')
  return (
    <span className="an-reel" data-clip="">
      {[...text].map((d, i) => (
        <span key={i} className="an-reel-slot">
          <span style={{ transform: `translateY(${-10 * Number(d)}%)` }}>
            {Array.from({ length: 10 }, (_, n) => (
              <i key={n}>{n}</i>
            ))}
          </span>
        </span>
      ))}
    </span>
  )
}

export function Drums({ c }: { c: WCtx }) {
  const ins = insOf(c.v)
  if (!ins) return <Idle glyph="g-nav" />
  const row = (key: string, glyph: GlyphName, value: number, digits: number, unit: string, rank: number) => ({
    key,
    rank,
    node: (
      <div className="an-drum" role="img" aria-label={`${c.f.num(value)} ${unit}`} style={{ '--n': digits }}>
        <Glyph name={glyph} className="dk-ico" />
        <Reel value={value} digits={digits} />
        <small>{unit}</small>
      </div>
    ),
  })
  const alt = altitudeOf(ins)
  const far = alt !== null && Math.abs(alt) >= 100000
  return (
    <Fit
      cell={[118, 34]}
      gap={6}
      items={[
        row('speed', 'g-speed', ins.speed, 4, 'm/s', 3),
        ...(alt === null ? [] : [row('alt', 'g-altitude', far ? alt / 1000 : alt, 5, far ? 'km' : 'm', 2)]),
        row('hdg', 'g-heading', wrap360(ins.heading), 3, '°', 1),
      ]}
    />
  )
}

export function Recorder({ c, room }: { c: WCtx; room: Room }) {
  const ins = insOf(c.v)
  const speed = useHistory(ins ? Math.abs(ins.speed) : null)
  const alt = useHistory(ins ? altitudeOf(ins) : null)
  if (!ins) return <Idle glyph="g-pulse" />
  const line = (xs: number[], top: number, tall: number) => {
    const lo = Math.min(...xs)
    const span = Math.max(1, Math.max(...xs) - lo)
    // The paper runs faster at first, so it is never blank for long.
    const step = 118 / Math.max(29, xs.length - 1)
    return xs.map((x, i) => `${(118 - (xs.length - 1 - i) * step).toFixed(1)},${(top + tall - ((x - lo) / span) * tall).toFixed(1)}`).join(' ')
  }
  const pen = (xs: number[], cls: string, top: number) => xs.length > 1 && <polyline className={`an-pen ${cls}`} points={line(xs, top, 22)} />
  const [far, unit] = alt.length ? c.f.dist(alt[alt.length - 1]) : ['—', 'm']
  return (
    <div className={`an-rec${room.tier === 's' ? '' : ' has-legend'}`}>
      {room.tier !== 's' && (
        <p className="an-legend">
          <span className="is-a">
            {c.f.num(ins.speed)} <small>m/s</small>
          </span>
          <span className="is-b">
            {far} <small>{unit}</small>
          </span>
        </p>
      )}
      <svg viewBox="0 0 120 56" preserveAspectRatio="none" aria-hidden="true">
        <path className="an-paper" d="M0 14h120M0 28h120M0 42h120M20 0v56M40 0v56M60 0v56M80 0v56M100 0v56" />
        {pen(speed, 'is-a', 3)}
        {pen(alt, 'is-b', 31)}
      </svg>
    </div>
  )
}
