import { alarmsOf, type AlarmId } from '../../../lib/alarm'
import { shipOf } from '../../../lib/telemetry'
import { LV, lvOf, Tile } from '../dials'
import { Glyph, type GlyphName } from '../glyphs'
import { Fit } from './fit'
import { Idle, pct } from './flight'
import { hitOf } from './ship'
import type { Room, WCtx } from './types'

const ALARM: Record<AlarmId, [GlyphName, string]> = {
  missile: ['g-flare', 'Missile'],
  pullup: ['g-vsi', 'Pull up!'],
  sink: ['g-vsi', 'Sinking fast'],
  hull: ['g-hull', 'Hull damaged'],
  health: ['g-heart', 'Low health'],
  oxygen: ['g-o2', 'Low oxygen'],
  shields: ['g-shield', 'Shields low'],
  radiation: ['g-rad', 'Radiation'],
  proximity: ['g-radar', 'Obstacle'],
  g: ['g-g', 'Too many Gs'],
  fuel: ['g-fuel', 'Low fuel'],
  qfuel: ['g-quantum', 'Low quantum'],
  boost: ['g-boost', 'Boost empty'],
  thirst: ['g-drink', 'Thirsty'],
  hunger: ['g-food', 'Hungry'],
}

export function Alarm({ c, room }: { c: WCtx; room: Room }) {
  if (!c.v.ship && !c.v.player) return <Idle glyph="g-alert" />
  const list = alarmsOf(c.v)
  const [top, ...rest] = list
  const word = top ? c.t(ALARM[top.id][1]) : c.t('All clear')
  const others = room.tier !== 's' && room.h >= 104 && rest.length > 0
  return (
    <div className={`al${others ? ' al--more' : ''}`} style={{ '--lv': LV[top?.level ?? 'good'] }}>
      <div className={`al-top${top?.level === 'alert' ? ' is-alert' : ''}${top ? '' : ' is-calm'}`} role="status">
        <Glyph name={top ? ALARM[top.id][0] : 'g-check'} className="dk-ico" />
        <strong style={{ '--len': Math.max(6, word.length) }}>{word}</strong>
        {!others && rest.length > 0 && <b className="al-count">+{rest.length}</b>}
      </div>
      {others && (
        <Fit
          cell={[40, 28]}
          gap={4}
          items={rest.map((x, i) => ({ key: x.id, rank: -i, node: <Tile glyph={ALARM[x.id][0]} state={x.level} title={c.t(ALARM[x.id][1])} /> }))}
        />
      )}
    </div>
  )
}

// Degrees from the nose. On six-sided shields, the top and bottom faces are drawn as side bars.
const AROUND: Record<number, number[]> = { 1: [0], 2: [0, 180], 4: [0, 180, 270, 90], 6: [0, 180, 270, 90] }

const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`
}
const arc = (from: number, to: number, r: number) => `M${polar(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(to, r)}`

export function ShieldMap({ c, room }: { c: WCtx; room: Room }) {
  const ship = shipOf(c.v)
  const sh = ship?.shields
  if (!sh) return <Idle glyph="g-shield" />
  const faces = sh.faces.length ? sh.faces : [sh.level]
  const around = AROUND[faces.length] ?? faces.map((_, i) => (i * 360) / faces.length)
  const half = Math.min(178, 180 / around.length) - 3
  const hull = ship.hull
  return (
    <svg className={`sm${hitOf(c.v) ? ' is-hit' : ''}`} viewBox="0 0 120 120" role="img" aria-label={c.t('Shields from above')}>
      {around.map((at, i) => (
        <g key={at} style={{ '--lv': LV[lvOf(faces[i]) === 'ink' ? 'info' : lvOf(faces[i])] }}>
          <path className="sm-track" d={arc(at - half, at + half, 52)} />
          <path
            className="sm-face"
            d={arc(at - half, at + half, 52)}
            pathLength={100}
            strokeDasharray={`${Math.max(0, faces[i]) * 100} 200`}
            strokeDashoffset={-(1 - Math.max(0, faces[i])) * 50}
          />
          {room.tier !== 's' && around.length < 7 && (
            <text className="sm-fig" x={polar(at, 40).split(' ')[0]} y={polar(at, 40).split(' ')[1]} dy="3">
              {pct(c, faces[i])}
            </text>
          )}
        </g>
      ))}
      {faces.length === 6 &&
        [faces[4], faces[5]].map((x, i) => (
          <g key={i} style={{ '--lv': LV[lvOf(x) === 'ink' ? 'info' : lvOf(x)] }}>
            <path className="sm-side" d={`M${50 + i * 20} 97v-9`} />
            <path className="sm-side is-on" d={`M${50 + i * 20} 97v${-9 * x}`} />
          </g>
        ))}
      <path
        className="sm-ship"
        d="M60 36l5 14 3 9 14 11v6l-15-4-1 6 5 4v3l-11-2-11 2v-3l5-4-1-6-15 4v-6l14-11 3-9z"
        style={{ '--lv': LV[hull === null ? 'off' : lvOf(hull, 0.5, 0.25)] }}
      />
    </svg>
  )
}
