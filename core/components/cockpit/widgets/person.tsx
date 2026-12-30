import type { Gauge } from '../../../lib/telemetry-view'
import { Bar, lvOf, lvOfBad, Pulse, Stat, Tile, type Lv } from '../dials'
import { Fit, type FitItem } from './fit'
import { Idle, pct } from './flight'
import type { Room, WCtx } from './types'

const worse = (lv: Lv) => (lv === 'alert' ? 20 : lv === 'warn' ? 10 : 0)

export function Vitals({ c, room }: { c: WCtx; room: Room }) {
  const vit = c.v.player?.vitals
  if (!vit) return <Idle glyph="g-heart" />
  const items: FitItem[] = []
  const gauge = (key: string, glyph: 'g-heart' | 'g-o2' | 'g-drink' | 'g-food', g: Gauge | null, rank: number, warn: number, alert: number) => {
    if (!g) return
    const lv = lvOf(g.ratio, warn, alert)
    items.push({ key, rank: rank + worse(lv), node: <Bar glyph={glyph} ratio={g.ratio} lv={lv} value={pct(c, g.ratio)} unit="%" /> })
  }
  gauge('health', 'g-heart', vit.health, 6, 0.5, 0.25)
  gauge('o2', 'g-o2', vit.oxygen, 5, 0.5, 0.2)
  const bt = vit.bodyTemp?.current
  if (bt !== undefined && bt > 0) {
    const lv: Lv = bt < 33 || bt > 40 ? 'alert' : bt < 35 || bt > 38.5 ? 'warn' : 'ink'
    items.push({ key: 'temp', rank: 4 + worse(lv), node: <Bar glyph="g-temp" ratio={(bt - 30) / 12} lv={lv} value={c.f.num(bt, 1)} unit="°C" /> })
  }
  gauge('thirst', 'g-drink', vit.thirst, 3, 0.3, 0.1)
  gauge('hunger', 'g-food', vit.hunger, 2, 0.3, 0.1)
  if (vit.heartRate > 0)
    items.push({
      key: 'bpm',
      rank: 1,
      node: (
        <div className="wd-bpm">
          <Stat glyph="g-pulse" value={c.f.num(vit.heartRate)} unit="bpm" lv="good" />
          {room.tier === 'l' && <Pulse bpm={vit.heartRate} />}
        </div>
      ),
    })
  if (!items.length) return <Idle glyph="g-heart" />
  return <Fit cell={[104, 20]} gap={4} items={items} />
}

export function Env({ c }: { c: WCtx }) {
  const p = c.v.player
  const env = p?.env
  const vit = p?.vitals
  if (!env && !vit) return <Idle glyph="g-air" />
  const items: FitItem[] = []
  if (env) {
    const rad = lvOfBad(env.radiation, 0.0001, 1)
    items.push({ key: 'air', rank: env.breathable ? 3 : 30, node: <Tile glyph="g-air" state={env.breathable ? 'on' : 'warn'} title={c.t('Breathable air')} /> })
    items.push({ key: 'rad', rank: 4 + worse(rad), node: <Stat glyph="g-rad" value={c.f.num(env.radiation, 2)} lv={rad} /> })
    const cold = env.temperature < -20 && env.temperature > -250
    const lv: Lv = env.temperature < -60 || env.temperature > 70 ? 'alert' : cold || env.temperature > 45 ? 'warn' : 'ink'
    items.push({ key: 'out', rank: 2 + worse(lv), node: <Stat glyph="g-temp" value={c.f.num(env.temperature)} unit="°C" lv={lv} /> })
  }
  if (vit) {
    items.push({ key: 'grav', rank: 1, node: <Stat glyph="g-gravity" value={c.f.num(vit.gravity, 2)} unit="g" /> })
    items.push({ key: 'press', rank: 0, node: <Stat glyph="g-pressure" value={c.f.num(vit.pressure, 2)} unit="atm" /> })
    if (vit.intoxication > 0)
      items.push({
        key: 'booze',
        rank: 5 + worse(lvOfBad(vit.intoxication, 0.01, 0.5)),
        node: <Stat glyph="g-booze" value={pct(c, vit.intoxication)} unit="%" lv={lvOfBad(vit.intoxication, 0.01, 0.5)} />,
      })
  }
  return <Fit cell={[96, 34]} gap={4} items={items} />
}

export function Zone({ c, room }: { c: WCtx; room: Room }) {
  const p = c.v.player
  if (!p) return <Idle glyph="g-peace" />
  const stars = Array.from({ length: 5 }, (_, i) => i < p.crimeStat)
  return (
    <div className={room.wide ? 'wd-cols' : 'wd-rows'}>
      <Tile glyph="g-peace" state={p.location?.armistice ? 'info' : 'off'} title={c.t('Armistice zone')} />
      <div className={`wd-stars${p.crimeStat ? ' is-wanted' : ''}`} role="meter" aria-label="CrimeStat" aria-valuenow={p.crimeStat}>
        {stars.map((on, i) => (
          <i key={i} className={on ? 'is-on' : undefined} />
        ))}
      </div>
    </div>
  )
}
