import { useEffect, useRef, useState } from 'react'
import type { Gauge, Placed } from '../../../lib/board'
import { Bar, Dial, lvOfBad, Stat, Tile, type Lv } from '../dials'
import type { Fmt } from '../format'
import { levelOf, metric, type Metric } from '../metrics'
import { Fit, type FitItem } from './fit'
import { Idle } from './flight'
import type { Room, WCtx } from './types'

const lvLow = (x: number, warn: number, alert: number): Lv => (x < alert ? 'alert' : x < warn ? 'warn' : 'ink')

export function Perf({ c }: { c: WCtx }) {
  const p = c.v.game?.perf
  if (!p) return <Idle glyph="g-cpu" />
  const items: FitItem[] = [{ key: 'fps', rank: 3, node: <Stat glyph="g-cpu" value={c.f.num(p.fps)} unit="fps" lv={lvLow(p.fps, 40, 25)} /> }]
  if (p.ping !== null) items.push({ key: 'ping', rank: 2, node: <Stat glyph="g-ping" value={c.f.num(p.ping)} unit="ms" lv={lvOfBad(p.ping, 80, 150)} /> })
  if (p.serverFps !== null)
    items.push({ key: 'srv', rank: 1, node: <Stat glyph="g-server" value={c.f.num(p.serverFps)} unit="fps" lv={lvLow(p.serverFps, 10, 5)} /> })
  return <Fit cell={[80, 28]} gap={4} items={items} />
}

// When this window first saw the stream.
let started: number | null = null

export function Clock({ c, room }: { c: WCtx; room: Room }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const hm = (ms: number, utc?: boolean) => new Date(ms).toLocaleTimeString(c.loc, { hour: '2-digit', minute: '2-digit', ...(utc ? { timeZone: 'UTC' } : {}) })
  const ut = c.v.game?.universeTime
  if (c.tel?.state.lastAt) started ??= now
  const main = <Stat glyph="g-clock" value={hm(now)} />
  if (room.tier === 's') return main
  return (
    <div className="wd-rows">
      {main}
      {ut ? <Stat glyph="g-map" value={hm(ut, true)} lv="off" /> : null}
      {started ? <Stat glyph="g-play" value={c.f.dur((now - started) / 1000)} lv="off" /> : null}
    </div>
  )
}

function valueText(m: Metric, x: number | null, f: Fmt): [string, string] {
  if (x === null) return ['—', m.ratio ? '%' : m.unit]
  if (m.ratio) return [f.num(x * 100), '%']
  if (m.id === 'heading') return [String(Math.round(x) % 360).padStart(3, '0'), '°']
  if (m.unit === 'm' && Math.abs(x) >= 10000) return [f.num(x / 1000, 1), 'km']
  if (m.unit === 's') return [f.dur(x), '']
  return [f.num(x, m.digits ?? 0), m.unit]
}

// One point per second at most.
export function useHistory(x: number | null, keep = 120): number[] {
  const list = useRef<{ at: number; x: number }[]>([])
  const now = Date.now()
  const last = list.current[list.current.length - 1]
  if (x !== null && (!last || now - last.at >= 1000)) {
    list.current.push({ at: now, x })
    if (list.current.length > keep) list.current.shift()
  }
  return list.current.map((p) => p.x)
}

function Spark({ points, min, max }: { points: number[]; min: number; max: number }) {
  const lo = Math.min(min, ...points)
  const hi = Math.max(lo + 1e-6, ...points, max)
  const step = 100 / Math.max(1, points.length - 1)
  const y = (p: number) => 28 - ((p - lo) / (hi - lo)) * 26
  const line = points.map((p, i) => `${(i * step).toFixed(1)},${y(p).toFixed(1)}`).join(' ')
  return (
    <svg className="wd-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      {points.length > 1 && (
        <>
          <polygon points={`0,30 ${line} 100,30`} />
          <polyline points={line} />
        </>
      )}
    </svg>
  )
}

const LV: Record<'ok' | 'warn' | 'alert', Lv> = { ok: 'ink', warn: 'warn', alert: 'alert' }

export function Value({ c, it }: { c: WCtx; it: Placed }) {
  const g: Gauge = it.gauge ?? { metric: 'speed', as: 'number' }
  const m = metric(g.metric)
  const x = m.read(c.v)
  const hist = useHistory(x)
  const lv = LV[levelOf(x, g.warn ?? m.warn, g.alert ?? m.alert, g.high ?? !!m.high)]
  const [num, unit] = valueText(m, x, c.f)
  const ratio = x === null ? null : (x - m.min) / (m.max - m.min || 1)
  if (g.as === 'ring') return <Dial glyph={m.glyph} ratio={ratio} lv={lv} value={num} unit={unit} />
  if (g.as === 'bar') return <Bar glyph={m.glyph} ratio={ratio} lv={lv} value={num} unit={unit} />
  const stat = <Stat glyph={m.glyph} value={num} unit={unit} lv={lv} />
  if (g.as === 'number') return stat
  return (
    <div className="wd-rows wd-rows--spark">
      {stat}
      <Spark points={m.ratio ? hist.map((p) => p * 100) : hist} min={m.ratio ? 0 : m.min} max={m.ratio ? 100 : m.max} />
    </div>
  )
}

const loopback = (addr: string) => /^(127\.|localhost|\[?::1)/.test(addr)

export function Link({ c }: { c: WCtx }) {
  const tel = c.tel
  if (!tel) return <Idle glyph="g-plug" />
  const r = tel.report
  const phase = r?.phase ?? 'disabled'
  const external = c.host.external || (!!r?.address && r.address !== 'demo' && !loopback(r.address))
  const items: FitItem[] = [
    {
      key: 'link',
      rank: 4,
      node: (
        <Tile
          glyph="g-plug"
          state={phase === 'streaming' ? 'on' : phase === 'connected' ? 'info' : phase === 'locked' ? 'alert' : 'off'}
          blink={phase === 'connected'}
          title={c.t('Link to the game')}
        />
      ),
    },
    {
      key: 'pass',
      rank: 3,
      node: <Tile glyph="g-key" state={phase === 'locked' ? 'alert' : r?.passphrase ? 'on' : 'off'} title={c.t('Passphrase')} />,
    },
    { key: 'net', rank: 1, node: <Tile glyph="g-net" state={external ? 'warn' : 'on'} title={external ? 'External' : 'Local Only'} /> },
    { key: 'perf', rank: 0, node: <Tile glyph="g-cpu" state={c.v.game?.perf ? 'on' : 'off'} title={c.t('Debug info')} /> },
  ]
  if (phase === 'streaming') items.push({ key: 'rate', rank: 2, node: <Stat glyph="g-signal" value={c.f.num(Math.round(tel.rate))} unit="/s" /> })
  return <Fit cell={[46, 40]} gap={4} items={items} />
}
