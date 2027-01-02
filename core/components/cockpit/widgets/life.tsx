import { useState } from 'react'
import { locationOf } from '../../../lib/mapdata'
import { Bar, LV, lvOf, Pulse, Stat, type Lv } from '../dials'
import { Glyph, type GlyphName } from '../glyphs'
import { Fit } from './fit'
import { Idle, pct } from './flight'
import type { Room, WCtx } from './types'

export function Rings({ c, room }: { c: WCtx; room: Room }) {
  const vit = c.v.player?.vitals
  if (!vit) return <Idle glyph="g-life" />
  const all: [string, GlyphName, number | null | undefined, number, number][] = [
    ['health', 'g-heart', vit.health?.ratio, 0.5, 0.25],
    ['o2', 'g-o2', vit.oxygen?.ratio, 0.5, 0.2],
    ['thirst', 'g-drink', vit.thirst?.ratio, 0.3, 0.1],
    ['hunger', 'g-food', vit.hunger?.ratio, 0.3, 0.1],
  ]
  const rings = all.flatMap(([key, glyph, x, warn, alert], i) => {
    if (x === null || x === undefined) return []
    const lv = lvOf(x, warn, alert)
    return [{ key, glyph, x: Math.max(0, Math.min(1, x)), color: lv === 'ink' ? `var(--ring-${i + 1})` : LV[lv], bad: lv !== 'ink' }]
  })
  const drawing = (
    <svg className="rg" viewBox="0 0 120 120" aria-hidden="true">
      {rings.map((r, i) => {
        const at = 53 - i * 12
        const len = 2 * Math.PI * at
        return (
          <g key={r.key} style={{ color: r.color }}>
            <circle className="rg-track" cx="60" cy="60" r={at} />
            <circle className="rg-fill" cx="60" cy="60" r={at} strokeDasharray={`${(r.x * len).toFixed(1)} ${len.toFixed(1)}`} transform="rotate(-90 60 60)" />
          </g>
        )
      })}
    </svg>
  )
  if (room.tier === 's' && !room.wide) return drawing
  return (
    <div className={room.wide || room.w > room.h * 1.2 ? 'wd-split' : 'wd-stack'}>
      {drawing}
      <Fit
        cell={[64, 20]}
        gap={4}
        items={rings.map((r, i) => ({
          key: r.key,
          rank: (r.bad ? 10 : 0) - i,
          node: (
            <div className="rg-key" style={{ color: r.color }}>
              <Stat glyph={r.glyph} value={pct(c, r.x)} unit="%" />
            </div>
          ),
        }))}
      />
    </div>
  )
}

export function Cardio({ c, room }: { c: WCtx; room: Room }) {
  const vit = c.v.player?.vitals
  if (!vit) return <Idle glyph="g-pulse" />
  const life = vit.health?.ratio ?? null
  const bpm = vit.heartRate
  const fast: Lv = bpm > 160 ? 'alert' : bpm > 120 ? 'warn' : 'good'
  const temp = vit.bodyTemp?.current
  const figures = [
    { key: 'bpm', rank: 3, node: <Stat glyph="g-heart" value={bpm > 0 ? c.f.num(bpm) : '—'} unit="bpm" lv={bpm > 0 ? fast : 'off'} /> },
    ...(life === null ? [] : [{ key: 'life', rank: 2, node: <Stat glyph="g-life" value={pct(c, life)} unit="%" lv={lvOf(life, 0.5, 0.25)} /> }]),
    ...(temp
      ? [{ key: 'temp', rank: 1, node: <Stat glyph="g-temp" value={c.f.num(temp, 1)} unit="°C" lv={temp < 35 || temp > 38.5 ? 'warn' : 'ink'} /> }]
      : []),
  ]
  return (
    <div className="cd" style={{ '--trace': LV[life !== null && life < 0.25 ? 'alert' : fast] }}>
      <div className="cd-screen">
        <Pulse bpm={bpm} />
      </div>
      <Fit cell={[room.tier === 's' ? 70 : 78, 26]} gap={4} items={figures} />
    </div>
  )
}

interface MergedContract {
  key: string
  title: string
  giver: string | null
  objective: string | null
  objectives: string[]
  done: number | null
  total: number | null
  endsAt: number | null
  tracked: boolean
}

// The telemetry knows the tracked contract, the game log knows them all.
function mergeContracts(c: WCtx): MergedContract[] {
  const tracked = c.v.player?.contract ?? null
  const held = c.party?.contracts ?? []
  const list: MergedContract[] = []
  if (tracked) {
    const match = held.find((h) => h.title.toLowerCase() === tracked.title.toLowerCase())
    list.push({
      key: match?.id ?? `t:${tracked.title.toLowerCase()}`,
      title: tracked.title,
      giver: tracked.giver,
      objective: tracked.objective ?? match?.objective ?? null,
      objectives: match?.objectives?.length ? match.objectives : tracked.objective ? [tracked.objective] : [],
      done: tracked.done,
      total: tracked.total,
      endsAt: tracked.endsAt,
      tracked: true,
    })
  }
  for (const h of held) {
    if (list.some((x) => x.title.toLowerCase() === h.title.toLowerCase())) continue
    list.push({
      key: h.id,
      title: h.title,
      giver: null,
      objective: h.objective ?? null,
      objectives: h.objectives ?? [],
      done: null,
      total: null,
      endsAt: null,
      tracked: false,
    })
  }
  return list
}

export function Contract({ c, room }: { c: WCtx; room: Room }) {
  const [pinned, setPinned] = useState<string | null>(null)
  const list = mergeContracts(c)
  if (!list.length) return <Idle glyph="g-file" />

  const ordered = pinned ? [...list.filter((x) => x.key === pinned), ...list.filter((x) => x.key !== pinned)] : list
  const main = ordered[0]
  const others = ordered.slice(1, 5)
  const left = main.endsAt === null ? null : (main.endsAt - Date.now()) / 1000
  const steps = main.total !== null && main.total > 0 && main.total <= 10

  return (
    <div className="ct ct--rich">
      <div className="ct-main">
        <div className="ct-head">
          <span className="ct-badge">{main.key === pinned ? c.t('PINNED') : main.tracked ? c.t('TRACKED') : c.t('ONGOING')}</span>
          {main.giver && <small className="ct-giver">{main.giver}</small>}
          {ordered.length > 1 && <span className="ct-count">{ordered.length}</span>}
        </div>
        <strong>{main.title}</strong>
        {room.tier !== 's' && main.objectives.length > 0 && (
          <ul className="ct-objs">
            {/* Several can be open at once, and the log does not say which ones are done. */}
            {main.objectives.slice(room.tier === 'l' ? -4 : -2).map((obj, idx) => {
              const isCurrent = obj === main.objective
              return (
                <li key={idx} className={isCurrent ? 'is-now' : undefined}>
                  <Glyph name="g-pin" size={11} />
                  <span>{obj}</span>
                </li>
              )
            })}
          </ul>
        )}
        <div className="ct-foot">
          {steps && main.done !== null && main.total !== null ? (
            <span className="ct-steps" role="meter" aria-valuenow={main.done} aria-valuemax={main.total}>
              {Array.from({ length: main.total }, (_, i) => (
                <i key={i} className={i < main.done! ? 'is-on' : undefined} />
              ))}
            </span>
          ) : main.total ? (
            <Bar ratio={(main.done ?? 0) / main.total} lv="info" value={`${main.done ?? 0}/${main.total}`} />
          ) : null}
          {left !== null && (
            <span className={`ct-time${left < 300 ? ' is-short' : ''}`}>
              <Glyph name="g-clock" className="dk-ico" /> {c.f.dur(left)}
            </span>
          )}
        </div>
      </div>

      {room.h >= 210 && others.length > 0 && (
        <div className="ct-others">
          {others.map((o) => (
            <button key={o.key} type="button" className="ct-other" onClick={() => setPinned(o.key)} title={c.t('Pin this contract')}>
              <span>{o.title}</span>
              {o.objective && <small>{o.objective}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function WhereAmI({ c, room }: { c: WCtx; room: Room }) {
  const loc = c.v.player?.location
  const path = loc?.path ?? []
  if (!loc || !path.length) return <Idle glyph="g-map" />
  const last = path[path.length - 1]
  const place = locationOf(loc).poi?.name
  const named = !place || path.some((x) => x.toLowerCase().includes(place.toLowerCase()))
  const name = named ? last : place
  const above = (named ? path.slice(0, -1) : [...path]).reverse()
  return (
    <div className="pl">
      <strong style={{ '--len': Math.max(8, Math.min(18, name.length)) }}>{name}</strong>
      {above.length > 0 && <p>{above.join(' · ')}</p>}
      {room.h >= 84 && loc.jurisdiction && (
        <p className="pl-law">
          <Glyph name={loc.armistice ? 'g-peace' : 'g-law'} className="dk-ico" /> <span>{loc.jurisdiction}</span>
        </p>
      )}
    </div>
  )
}
