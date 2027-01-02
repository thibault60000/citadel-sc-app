import { useEffect, useState } from 'react'
import { isLive, netOf, perHour, secondsOf, totalsOf, worthShowing, type Session, type SessionEntry } from '../../../lib/session'
import { LV, Stat, type Lv } from '../dials'
import type { Fmt } from '../format'
import { Glyph, type GlyphName } from '../glyphs'
import { Fit, type FitItem } from './fit'
import { Idle } from './flight'
import type { Room, WCtx } from './types'

const UNIT = 'aUEC'

function useNow(ms: number): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

// 1,254,300 or 1.25M when there is little room.
function money(f: Fmt, n: number, short: boolean): string {
  const size = Math.abs(n)
  if (short && size >= 1e9) return `${f.num(n / 1e9, 2)}B`
  if (short && size >= 1e6) return `${f.num(n / 1e6, 2)}M`
  if (short && size >= 1e4) return `${f.num(n / 1e3, size >= 1e5 ? 0 : 1)}k`
  return f.num(n)
}
const signed = (f: Fmt, n: number, short: boolean) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(f, Math.abs(n), short)}`
const toneOf = (n: number): Lv => (n > 0 ? 'good' : n < 0 ? 'warn' : 'ink')

function Kpi({ label, value, unit, glyph, lv = 'ink' }: { label: string; value: string; unit?: string; glyph: GlyphName; lv?: Lv }) {
  return (
    <div className="wd-kpi" style={{ '--lv': LV[lv] }}>
      <small>
        <Glyph name={glyph} size={12} /> {label}
      </small>
      <b style={{ '--len': Math.max(4, value.length + (unit ? unit.length * 0.62 : 0)) }}>
        {value}
        {unit && <i>{unit}</i>}
      </b>
    </div>
  )
}

export function SessionStats({ c, room }: { c: WCtx; room: Room }) {
  const now = useNow(1000)
  const s = c.session?.current
  if (!s) return <Idle glyph="g-pulse" />
  const live = isLive(s, now)
  const secs = secondsOf(s, live ? now : undefined)
  const net = netOf(s)
  const rate = perHour(net, secs)
  const short = room.w < 420
  const known = s.balance !== null
  const items: FitItem[] = [
    { key: 'net', rank: 9, node: <Kpi glyph="g-coins" label={c.t('Net gain')} value={known ? signed(c.f, net, short) : '—'} unit={UNIT} lv={toneOf(net)} /> },
    { key: 'rate', rank: 8, node: <Kpi glyph="g-speed" label={c.t('Per hour')} value={known && rate !== null ? signed(c.f, rate, true) : '—'} unit={UNIT} /> },
    { key: 'time', rank: 7, node: <Kpi glyph="g-clock" label={live ? c.t('Session') : c.t('Last session')} value={c.f.dur(secs)} /> },
    { key: 'contracts', rank: 6, node: <Kpi glyph="g-file" label={c.t('Contracts')} value={c.f.num(s.contracts)} /> },
    { key: 'kills', rank: 5, node: <Kpi glyph="g-crosshair" label={c.t('Ships destroyed')} value={c.f.num(s.kills)} /> },
    { key: 'deaths', rank: 4, node: <Kpi glyph="g-skull" label={c.t('Deaths')} value={c.f.num(s.deaths)} lv={s.deaths ? 'warn' : 'ink'} /> },
    { key: 'blueprints', rank: 3, node: <Kpi glyph="g-blueprint" label={c.t('Blueprints')} value={c.f.num(s.blueprints)} /> },
    { key: 'jumps', rank: 2, node: <Kpi glyph="g-quantum" label={c.t('Jumps')} value={c.f.num(s.jumps)} /> },
  ]
  if (s.lost) items.push({ key: 'lost', rank: 1, node: <Kpi glyph="g-hull" label={c.t('Ships lost')} value={c.f.num(s.lost)} lv="warn" /> })
  if (s.failed) items.push({ key: 'failed', rank: 1, node: <Kpi glyph="g-close" label={c.t('Contracts failed')} value={c.f.num(s.failed)} lv="warn" /> })
  return <Fit cell={[108, 48]} gap={4} items={items} />
}

// The balance is a level held between two payments, so the line goes in steps.
function BalanceLine({ c, s, end }: { c: WCtx; s: Session; end: number }) {
  const points = s.points ?? []
  if (points.length < 2) return null
  const from = points[0][0]
  const span = Math.max(1, end - from)
  const values = points.map((p) => p[1])
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const x = (at: number) => ((at - from) / span) * 100
  const y = (v: number) => 37 - ((v - lo) / Math.max(1, hi - lo)) * 34
  let path = `M0 ${y(values[0]).toFixed(1)}`
  for (const [at, v] of points.slice(1)) path += `H${x(at).toFixed(1)}V${y(v).toFixed(1)}`
  path += 'H100'
  return (
    <div className="wd-line">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={c.t('Balance over the session')}>
        <path className="is-area" d={`${path}V40H0Z`} />
        <path d={path} />
        {points.slice(1).map(([at, v], i) => (
          <rect key={`${at}-${i}`} x={Math.max(0, x(at) - 1.5)} y="0" width="3" height="40">
            <title>{`${new Date(at).toLocaleTimeString(c.loc, { hour: '2-digit', minute: '2-digit' })} · ${c.f.num(v)} ${UNIT} (${signed(c.f, v - values[i], false)})`}</title>
          </rect>
        ))}
      </svg>
      <small>{money(c.f, hi, true)}</small>
      <small>{money(c.f, lo, true)}</small>
    </div>
  )
}

export function Wallet({ c, room }: { c: WCtx; room: Room }) {
  const now = useNow(5000)
  const s = c.session?.current ?? null
  const balance = c.v.player?.balance ?? s?.balance ?? null
  if (balance === null) return <Idle glyph="g-coins" />
  const main = <Stat glyph="g-coins" value={money(c.f, balance, room.w < 190)} unit={room.w < 130 ? undefined : UNIT} />
  if (room.h < 84 || !s) return main
  const net = netOf(s)
  const last = s.entries?.find((e) => e.amount)
  return (
    <div className="wd-wallet">
      {main}
      <p className="wd-wallet-sum">
        <b style={{ color: LV[toneOf(net)] }}>{signed(c.f, net, room.w < 260)}</b> <span>{c.t('this session')}</span>
      </p>
      {room.h >= 150 && <BalanceLine c={c} s={s} end={isLive(s, now) ? now : s.ended} />}
      {room.h >= 190 && last?.amount && (
        <p className="wd-wallet-last">
          <span>{labelOf(c, last)}</span> <b>{signed(c.f, last.amount, true)}</b>
        </p>
      )}
    </div>
  )
}

const KIND: Record<string, [GlyphName, string]> = {
  money: ['g-coins', 'Other'],
  contract: ['g-check', 'Contract complete'],
  failed: ['g-close', 'Contract failed'],
  withdrawn: ['g-undo', 'Contract withdrawn'],
  kill: ['g-crosshair', 'Ship destroyed'],
  lost: ['g-hull', 'Ship lost'],
  death: ['g-skull', 'Death'],
  blueprint: ['g-blueprint', 'Blueprint received'],
  buy: ['g-dock', 'Goods bought'],
  sell: ['g-dock', 'Goods sold'],
}

// AI ships have longer class names than the ship they fly.
export function shipName(c: WCtx, cls: string): string {
  const ships = c.bundle?.ships ?? []
  let best: { name: string; len: number } | null = null
  for (const s of ships) if (cls.startsWith(s.cls) && s.cls.length > (best?.len ?? 0)) best = { name: s.name, len: s.cls.length }
  return best?.name ?? cls.replace(/_/g, ' ')
}

function labelOf(c: WCtx, e: SessionEntry): string {
  const label = e.kind === 'money' ? c.t((e.amount ?? 0) > 0 ? 'Money received' : 'Money spent') : c.t(KIND[e.kind]?.[1] ?? e.kind)
  if (!e.text) return label
  if (e.kind === 'contract') return e.text
  return `${label} · ${e.kind === 'kill' || e.kind === 'lost' ? shipName(c, e.text) : e.text}`
}

export function Ledger({ c, room }: { c: WCtx; room: Room }) {
  const entries = c.session?.current?.entries ?? []
  if (!entries.length) return <Idle glyph="g-file" />
  const shown = Math.max(1, Math.floor((room.h + 3) / 29))
  return (
    <ul className="wd-ledger">
      {entries.slice(0, shown).map((e, i) => (
        <li key={`${e.at}-${i}`}>
          {room.w >= 220 && <time>{new Date(e.at).toLocaleTimeString(c.loc, { hour: '2-digit', minute: '2-digit' })}</time>}
          <Glyph name={KIND[e.kind]?.[0] ?? 'g-file'} size={14} />
          <span>{labelOf(c, e)}</span>
          {e.amount ? <b style={{ color: LV[toneOf(e.amount)] }}>{signed(c.f, e.amount, room.w < 360)}</b> : null}
        </li>
      ))}
    </ul>
  )
}

const PERIODS = [
  [7, '7 days'],
  [30, '30 days'],
  [0, 'All'],
] as const
const DAY_MS = 86_400_000

function Bars({ c, list, width }: { c: WCtx; list: Session[]; width: number }) {
  const shown = list.slice(0, Math.max(3, Math.min(30, Math.floor(width / 16)))).reverse()
  const nets = shown.map(netOf)
  const hi = Math.max(0, ...nets)
  const lo = Math.min(0, ...nets)
  const span = Math.max(1, hi - lo)
  return (
    <div className="wd-bars" role="img" aria-label={c.t('Net gain per session')}>
      <i className="wd-bars-zero" style={{ top: `${(hi / span) * 100}%` }} />
      {shown.map((s, i) => {
        const n = nets[i]
        const day = new Date(s.started).toLocaleDateString(c.loc, { weekday: 'short', day: 'numeric', month: 'short' })
        return (
          <span key={s.started} title={`${day} · ${signed(c.f, n, false)} ${UNIT} · ${c.f.dur(secondsOf(s))}`}>
            <i
              className={n < 0 ? 'is-loss' : undefined}
              style={{ top: `${((hi - Math.max(0, n)) / span) * 100}%`, height: `${(Math.abs(n) / span) * 100}%` }}
            />
          </span>
        )
      })}
    </div>
  )
}

export function History({ c, room }: { c: WCtx; room: Room }) {
  const [days, setDays] = useState<number>(7)
  const s = c.session
  const all = s ? [...(s.current ? [s.current] : []), ...s.past].filter((x) => x.channel === (s.current?.channel ?? x.channel) && worthShowing(x)) : []
  if (!all.length) return <Idle glyph="g-signal" />
  const list = days ? all.filter((x) => Date.now() - x.started < days * DAY_MS) : all
  const sum = totalsOf(list)
  const rate = perHour(sum.net, sum.seconds)
  const items: FitItem[] = [
    { key: 'net', rank: 9, node: <Kpi glyph="g-coins" label={c.t('Net gain')} value={signed(c.f, sum.net, true)} unit={UNIT} lv={toneOf(sum.net)} /> },
    { key: 'rate', rank: 8, node: <Kpi glyph="g-speed" label={c.t('Per hour')} value={rate === null ? '—' : signed(c.f, rate, true)} unit={UNIT} /> },
    { key: 'time', rank: 7, node: <Kpi glyph="g-clock" label={c.t('Time played')} value={`${c.f.num(sum.seconds / 3600, 1)} h`} /> },
    { key: 'sessions', rank: 6, node: <Kpi glyph="g-play" label={c.t('Sessions')} value={c.f.num(sum.sessions)} /> },
    { key: 'contracts', rank: 5, node: <Kpi glyph="g-file" label={c.t('Contracts')} value={c.f.num(sum.contracts)} /> },
    { key: 'kd', rank: 4, node: <Kpi glyph="g-crosshair" label={c.t('Kills / deaths')} value={`${c.f.num(sum.kills)} / ${c.f.num(sum.deaths)}`} /> },
  ]
  return (
    <div className="wd-hist">
      <div className="wd-hist-tabs" role="group" aria-label={c.t('Period')}>
        {PERIODS.map(([n, name]) => (
          <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>
            {c.t(name)}
          </button>
        ))}
      </div>
      <Fit cell={[100, 44]} gap={4} items={items} />
      {room.h >= 180 && list.length > 1 && <Bars c={c} list={list} width={room.w} />}
    </div>
  )
}
