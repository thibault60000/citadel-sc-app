import { useEffect, useState } from 'react'
import { readStoredJson, writeStored } from '../../../lib/storage'
import { Glyph } from '../glyphs'
import type { Room, WCtx } from './types'

// Radar signature of a single rock. A cluster shows a multiple of it.
const RS_SIGNATURES: { base: number; name: string; kind: string }[] = [
  { base: 1660, name: 'Atacamite / Quartz', kind: 'Rock' },
  { base: 1700, name: 'Felsic / Quantanium / Gold', kind: 'C/M/Q Asteroid' },
  { base: 1720, name: 'Gneiss', kind: 'Rock' },
  { base: 1740, name: 'Granite', kind: 'Rock' },
  { base: 1760, name: 'Igneous', kind: 'Rock' },
  { base: 1780, name: 'Obsidian', kind: 'Rock' },
  { base: 1800, name: 'Quartzite / Shale', kind: 'Rock' },
  { base: 1850, name: 'S-Type Asteroid', kind: 'Asteroid' },
  { base: 1900, name: 'P-Type Asteroid', kind: 'Asteroid' },
  { base: 2000, name: 'Salvage panels', kind: 'Salvage' },
  { base: 620, name: 'ROC / FPS gems', kind: 'Crystals' },
]

function identifyRs(val: number): { name: string; count: number; kind: string } | null {
  if (!Number.isFinite(val) || val < 500) return null
  for (const sig of RS_SIGNATURES) {
    const n = Math.round(val / sig.base)
    if (n >= 1 && n <= 24 && Math.abs(val - n * sig.base) <= n * 15) {
      return { name: sig.name, count: n, kind: sig.kind }
    }
  }
  return null
}

export function MiningScan({ c }: { c: WCtx; room: Room }) {
  const [rs, setRs] = useState('')
  const [mass, setMass] = useState('8500')
  const [res, setRes] = useState('35')
  const match = identifyRs(Number(rs))
  const m = Number(mass) || 0
  const r = Math.max(0, Math.min(95, Number(res) || 0))
  const neededPower = m > 0 ? Math.round((m * 0.28) / Math.max(0.05, 1 - r / 100)) : 0
  const difficulty = neededPower > 4500 ? 'MOLE / Gadgets' : neededPower > 2200 ? 'Prospector + Surge/Sabir' : 'Easy solo'

  return (
    <div className="wd-mine">
      <div className="wd-mine-row">
        <label>
          <span>RS SCAN</span>
          <input value={rs} onChange={(e) => setRs(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 3400" />
        </label>
        <div className="wd-mine-res">
          {match ? (
            <>
              <b>
                {match.count}× {match.name}
              </b>
              <small>{c.t(match.kind)}</small>
            </>
          ) : (
            <small>{rs ? c.t('Unknown signature') : c.t('Enter an RS signature')}</small>
          )}
        </div>
      </div>
      <div className="wd-mine-break">
        <label>
          <span>{c.t('MASS')}</span>
          <input value={mass} onChange={(e) => setMass(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </label>
        <label>
          <span>{c.t('RESIST. %')}</span>
          <input value={res} onChange={(e) => setRes(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        </label>
        <div className="wd-mine-pwr">
          <b>{neededPower} W</b>
          <small>{c.t(difficulty)}</small>
        </div>
      </div>
    </div>
  )
}

interface RefineryOrder {
  id: string
  station: string
  ore: string
  endsAt: number
}

const REF_KEY = 'cit.refinery.orders'

export function RefineryOrders({ c }: { c: WCtx; room: Room }) {
  const [orders, setOrders] = useState(() => readStoredJson<RefineryOrder[]>(REF_KEY, []))
  const [ore, setOre] = useState('Quantanium')
  const [station, setStation] = useState('ARC-L1')
  const [mins, setMins] = useState('45')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!orders.length) return
    const id = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(id)
  }, [orders.length])

  const save = (next: RefineryOrder[]) => {
    setOrders(next)
    writeStored(REF_KEY, JSON.stringify(next))
  }

  const add = () => {
    const m = Math.max(1, Number(mins) || 30)
    save([{ id: `r-${Date.now()}`, station: station.trim() || 'Station', ore: ore.trim() || 'Ore', endsAt: Date.now() + m * 60_000 }, ...orders].slice(0, 12))
  }

  return (
    <div className="wd-ref">
      <div className="wd-ref-add">
        <input value={ore} onChange={(e) => setOre(e.target.value)} placeholder={c.t('Ore')} />
        <input value={station} onChange={(e) => setStation(e.target.value)} placeholder="ARC-L1" />
        <input className="wd-ref-min" value={mins} onChange={(e) => setMins(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="min" />
        <button type="button" onClick={add} title={c.t('Add order')}>
          <Glyph name="g-plus" size={12} />
        </button>
      </div>
      <ul className="wd-ref-list">
        {!orders.length && <li className="wd-note">{c.t('No tracked refinery orders.')}</li>}
        {orders.map((o) => {
          const left = Math.max(0, Math.round((o.endsAt - now) / 1000))
          const done = left === 0
          return (
            <li key={o.id} className={done ? 'is-done' : undefined}>
              <span>
                <b>{o.ore}</b> <small>{o.station}</small>
              </span>
              <span className="wd-ref-right">
                <strong>{done ? c.t('READY') : c.f.dur(left)}</strong>
                <button type="button" onClick={() => save(orders.filter((x) => x.id !== o.id))} aria-label={c.t('Remove')}>
                  ×
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const REGIONS: Record<string, string> = {
  euw: 'EU WEST',
  euc: 'EU CENTRAL',
  eun: 'EU NORTH',
  use: 'US EAST',
  usw: 'US WEST',
  usc: 'US CENTRAL',
  apse: 'AUSTRALIA',
  apne: 'ASIA',
}

function prettyShard(raw: string | null | undefined): string {
  if (!raw) return '—'
  const m = /^([a-z]{2,6})_([a-z]+)\d*[a-z]?_\d+_(\d+)$/i.exec(raw)
  if (!m) return raw
  const reg = REGIONS[m[2].toLowerCase()] ?? m[2].toUpperCase()
  return `${reg} ${m[3]}`
}

export function ServerHealth({ c }: { c: WCtx; room: Room }) {
  const perf = c.v.game?.perf
  const [hist, setHist] = useState<number[]>([])
  const sfps = perf?.serverFps ?? null

  useEffect(() => {
    if (sfps === null || sfps <= 0) return
    setHist((h) => [...h.slice(-39), sfps])
  }, [sfps])

  const shard = prettyShard(c.party?.shard ?? perf?.shard)
  const pts = hist.length > 1 ? hist.map((v, i) => `${((i / (hist.length - 1)) * 100).toFixed(1)},${(34 - Math.min(30, v) * 1.05).toFixed(1)}`).join(' ') : ''
  const area = pts ? `0,36 ${pts} 100,36` : ''

  return (
    <div className="wd-srv">
      <div className="wd-srv-head">
        <b>{shard}</b>
        <span className={sfps !== null && sfps < 8 ? 'is-bad' : sfps !== null && sfps < 15 ? 'is-warn' : 'is-ok'}>
          {sfps !== null ? `${Math.round(sfps)} SFPS` : '— SFPS'}
        </span>
      </div>
      {pts && (
        <svg className="wd-srv-spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={area} fill="var(--cyan)" fillOpacity="0.16" />
          <polyline points={pts} fill="none" stroke="var(--cyan)" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <div className="wd-srv-grid">
        <div>
          <small>CLIENT</small>
          <b>{perf?.fps ? `${Math.round(perf.fps)} FPS` : '—'}</b>
        </div>
        <div>
          <small>PING</small>
          <b>{perf?.ping != null ? `${Math.round(perf.ping)} ms` : '—'}</b>
        </div>
        <div>
          <small>{c.t('LOSS')}</small>
          <b>{perf?.loss != null ? `${perf.loss.toFixed(1)} %` : '0 %'}</b>
        </div>
      </div>
    </div>
  )
}
