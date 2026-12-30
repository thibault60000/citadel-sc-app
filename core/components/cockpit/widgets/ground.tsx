import { useState } from 'react'
import { countermeasure, shipOf, wrap360, type TelemetryView } from '../../../lib/telemetry'
import { Bar, Dial, lvOf, type Lv } from '../dials'
import { Glyph, type GlyphName } from '../glyphs'
import { fireCockpitAction } from './action'
import { Idle, pad3, pct } from './flight'
import { hitOf, prettyClass } from './ship'
import type { Room, WCtx } from './types'
import { useFlash } from './useFlash'

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
const cardinalOf = (deg: number) => CARDINALS[Math.round(wrap360(deg) / 45) % 8]

// Beyond these, a suit no longer copes for long.
const isHarsh = (celsius: number | undefined) => celsius !== undefined && (celsius < -45 || celsius > 65)

const hasNightVision = (v: TelemetryView) => !!v.ship?.nightVision || !!v.turret?.nightVision

export function GroundSpeed({ c, room }: { c: WCtx; room: Room }) {
  const ship = shipOf(c.v)
  const ins = ship?.instruments
  if (!ship || !ins) return <Idle glyph="g-ground" />
  const kmh = Math.round(ins.speed * 3.6)
  const topKmh = kmh > 180 ? 320 : 180
  const res = ins.boost.reserves
  const resLv: Lv = ins.boost.critical ? 'alert' : lvOf(res)
  const label = prettyClass(ship.name || ship.className || '').trim()
  const dial = (
    <Dial
      glyph={ins.boost.engaged ? 'g-boost' : 'g-ground'}
      ratio={Math.min(1, kmh / topKmh)}
      lv={ins.boost.engaged ? 'info' : 'ink'}
      value={c.f.num(kmh)}
      unit="km/h"
    />
  )
  if (room.tier === 's') return dial
  return (
    <div className={`gv-spd${room.wide ? ' is-wide' : ''}`}>
      <div className="gv-spd-dial">{dial}</div>
      <div className="gv-spd-meta">
        {label && <strong className="gv-name">{label}</strong>}
        <div className="gv-spd-sub">
          <span>{c.f.num(ins.speed, 1)} m/s</span>
          <span className={ship.assists?.ifcs_speed_limiter ? 'is-on' : undefined}>LIM</span>
          <span className={ship.lights ? 'is-on' : undefined}>{c.t('HEADLIGHTS')}</span>
          <span className={hasNightVision(c.v) ? 'is-on' : undefined}>NVG</span>
        </div>
        <Bar glyph="g-boost" ratio={res} lv={resLv} value={pct(c, res)} unit="%" />
      </div>
    </div>
  )
}

export function GroundStrip({ c }: { c: WCtx; room: Room }) {
  const ship = shipOf(c.v)
  const ins = ship?.instruments
  if (!ship || !ins) return <Idle glyph="g-ground" />
  const p = c.v.player
  const kmh = Math.round(ins.speed * 3.6)
  const hdg = wrap360(ins.heading)
  const grav = p?.vitals?.gravity
  const temp = p?.env?.temperature
  const breathable = p?.env?.breathable
  const nvg = hasNightVision(c.v)
  const cells: [string, string, 'ok' | 'warn' | 'bad' | null][] = [
    ['SPD', `${c.f.num(kmh)} km/h`, ins.boost.engaged ? 'ok' : null],
    ['HDG', `${pad3(hdg)}° ${cardinalOf(hdg)}`, null],
    ['GRAV', grav !== undefined ? `${c.f.num(grav, 2)} g` : '—', null],
    ['EXT', temp !== undefined ? `${Math.round(temp)} °C` : '—', isHarsh(temp) ? 'warn' : null],
    ['AIR', breathable === undefined ? '—' : breathable ? 'OK' : c.t('HELMET!'), breathable === false ? 'bad' : breathable ? 'ok' : null],
    ['HEADLIGHTS', ship.lights ? 'ON' : 'OFF', ship.lights ? 'ok' : null],
    ['NVG', nvg ? 'ON' : 'OFF', nvg ? 'ok' : null],
    ['BOOST', `${pct(c, ins.boost.reserves)}%`, ins.boost.reserves < 0.25 ? 'bad' : null],
  ]
  return (
    <div className="gv-strip">
      {cells.map(([lbl, val, tone]) => (
        <div key={lbl} className={`gv-strip-cell${tone ? ` is-${tone}` : ''}`}>
          <small>{lbl}</small>
          <b>{val}</b>
        </div>
      ))}
    </div>
  )
}

export function GroundArmor({ c, room }: { c: WCtx; room: Room }) {
  const ship = shipOf(c.v)
  if (!ship) return <Idle glyph="g-shield" />
  const hull = ship.hull
  const sh = ship.shields?.level ?? null
  const hit = hitOf(c.v)
  const wpns = c.v.weapons?.weapons ?? []
  const readyWpn = wpns.filter((w) => w.ready).length
  const decoy = countermeasure(c.v, 'decoy')
  const noise = countermeasure(c.v, 'noise')
  const nvg = hasNightVision(c.v)
  const pwr = ship.power

  const hullPct = hull !== null ? Math.round(hull * 100) : null
  const shPct = sh !== null ? Math.round(sh * 100) : null
  const hullLv = lvOf(hull, 0.5, 0.25)
  const shLv = lvOf(sh)

  return (
    <div className={`gv-arm${hit ? ' is-hit' : ''}`}>
      <div className="gv-arm-bars">
        <div className={`gv-arm-meter is-${hullLv}`}>
          <div className="gv-arm-row">
            <span>
              <Glyph name="g-hull" size={12} /> {c.t('ARMOR')}
            </span>
            <b>{hullPct !== null ? `${c.f.num(hullPct)} %` : '—'}</b>
          </div>
          <div className="gv-arm-track">
            <i style={{ width: `${hullPct ?? 0}%` }} />
          </div>
        </div>
        {shPct !== null && (
          <div className={`gv-arm-meter is-${shLv}`}>
            <div className="gv-arm-row">
              <span>
                <Glyph name="g-shield" size={12} /> {c.t('SHIELDS')}
              </span>
              <b>{c.f.num(shPct)} %</b>
            </div>
            <div className="gv-arm-track">
              <i style={{ width: `${shPct}%` }} />
            </div>
          </div>
        )}
      </div>
      {room.tier !== 's' && (
        <div className="gv-arm-chips">
          <span className={pwr?.powerplants ? 'is-on' : 'is-off'}>PWR</span>
          <span className={pwr?.engines ? 'is-on' : 'is-off'}>{c.t('ENG')}</span>
          <span className={pwr?.weapons ? 'is-on' : 'is-off'}>
            {c.t('WEAPONS')} {wpns.length ? `${readyWpn}/${wpns.length}` : ''}
          </span>
          <span className={nvg ? 'is-on' : undefined}>{c.v.turret ? 'TURRET NVG' : 'NVG'}</span>
          {decoy !== undefined && (
            <span>
              <Glyph name="g-flare" size={11} /> {decoy}
            </span>
          )}
          {noise !== undefined && (
            <span>
              <Glyph name="g-pulse" size={11} /> {noise}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

interface GroundBtn {
  id: string
  label: string
  glyph: GlyphName
  active?: (v: TelemetryView) => boolean
  loc?: boolean
}

const GROUND_BTNS: GroundBtn[] = [
  { id: 'v_lights', label: 'Headlights', glyph: 'g-lights', active: (v) => !!v.ship?.lights },
  { id: 'v_light_amplification_toggle', label: 'Night vision', glyph: 'g-night', active: hasNightVision },
  { id: 'v_flightready', label: 'Engine', glyph: 'g-engine', active: (v) => !!v.ship?.power?.engines },
  { id: 'v_power_toggle', label: 'Power', glyph: 'g-power', active: (v) => !!v.ship?.power?.powerplants },
  { id: 'v_open_all_doors', label: 'Open ramp', glyph: 'g-door-open', active: (v) => v.ship?.doors?.open === true },
  { id: 'v_close_all_doors', label: 'Close ramp', glyph: 'g-door', active: (v) => v.ship?.doors?.open === false },
  { id: 'v_lock_all_doors', label: 'Lock', glyph: 'g-lock', active: (v) => v.ship?.doors?.locked === true },
  { id: 'v_invoke_ping', label: 'Radar ping', glyph: 'g-beacon' },
  { id: 'showlocation', label: 'Position', glyph: 'g-pin', loc: true },
]

export function GroundControls({ c }: { c: WCtx; room: Room }) {
  const [msg, flash] = useFlash(2200)
  const run = async (btn: GroundBtn) => {
    const res = btn.loc ? await c.host.sendShowLocation?.() : await fireCockpitAction(c, btn.id)
    flash(res ? c.t(res.message) : c.t('Enable keybinds in Settings'))
  }
  return (
    <div className="gv-ctrl">
      <div className="gv-ctrl-grid">
        {GROUND_BTNS.map((b) => {
          const on = c.v.aboard && b.active ? b.active(c.v) : false
          return (
            <button key={b.id} type="button" className={`gv-ctrl-btn${on ? ' is-on' : ''}`} onClick={() => void run(b)}>
              <Glyph name={b.glyph} size={15} />
              <span>{c.t(b.label)}</span>
            </button>
          )
        })}
      </div>
      {msg && <p className="gv-ctrl-msg">{msg}</p>}
    </div>
  )
}

// Radar signature of a single ROC gem. A cluster shows a multiple of it.
const ROC_SIGNATURE = 620

const ROC_GEMS: [string, string, number][] = [
  ['Janalite', 'Caves', 18000],
  ['Feynmaline', 'Surface', 310],
  ['Hadanite', 'Surface', 275],
  ['Glacosite', 'Surface', 240],
  ['Aphorite', 'Surface', 152],
  ['Dolivine', 'Surface', 130],
]

export function GroundMining({ c, room }: { c: WCtx; room: Room }) {
  const [rs, setRs] = useState('')
  const [msg, flash] = useFlash(2000)
  const p = c.v.player
  const temp = p?.env?.temperature
  const grav = p?.vitals?.gravity
  const air = p?.env?.breathable

  const signature = Number(rs)
  const gemCount = signature >= 580 ? Math.round(signature / ROC_SIGNATURE) : 0
  const isRocMatch = gemCount >= 1 && gemCount <= 20 && Math.abs(signature - gemCount * ROC_SIGNATURE) <= gemCount * 20

  const fire = async (action: string) => {
    const res = await fireCockpitAction(c, action)
    flash(res.message)
  }

  return (
    <div className="gv-mine">
      <div className="gv-mine-env">
        <span className={isHarsh(temp) ? 'is-warn' : undefined}>
          <Glyph name="g-temp" size={12} /> {temp !== undefined ? `${Math.round(temp)} °C` : '—'}
        </span>
        <span>
          <Glyph name="g-gravity" size={12} /> {grav !== undefined ? `${c.f.num(grav, 2)} g` : '—'}
        </span>
        <span className={air === false ? 'is-bad' : air ? 'is-ok' : undefined}>
          <Glyph name="g-air" size={12} /> {air === undefined ? '—' : air ? c.t('Air OK') : c.t('Helmet')}
        </span>
      </div>

      {(c.v.aboard || !c.v.player) && (
        <div className="gv-mine-acts">
          <button type="button" onClick={() => void fire('v_set_mining_mode')}>
            <Glyph name="g-drill" size={13} /> {c.t('Mining Mode')}
          </button>
          <button type="button" onClick={() => void fire('v_toggle_mining_laser_type')}>
            <Glyph name="g-mode" size={13} /> {c.t('Fracture / Extract')}
          </button>
          <button type="button" onClick={() => void fire('v_invoke_ping')}>
            <Glyph name="g-beacon" size={13} /> {c.t('Ping')}
          </button>
        </div>
      )}

      <div className="gv-mine-rs">
        <label>
          <span>{c.t('RS GEMS')}</span>
          <input value={rs} onChange={(e) => setRs(e.target.value.replace(/\D/g, '').slice(0, 5))} placeholder="e.g. 3100" />
        </label>
        <div className="gv-mine-res">
          {isRocMatch ? (
            <>
              <b>
                {gemCount}× {c.t('ROC Crystals')}
              </b>
              <small>{gemCount * ROC_SIGNATURE} RS</small>
            </>
          ) : (
            <small>{rs ? c.t('Not a ROC signature (base 620)') : c.t('Multiple of 620 = ROC gems')}</small>
          )}
        </div>
      </div>

      {room.h >= 195 && (
        <div className="gv-mine-gems">
          {ROC_GEMS.map(([name, where, price]) => (
            <div key={name} className="gv-gem">
              <b>{name}</b>
              <small>{c.t(where)}</small>
              <em>{c.f.num(price)} aUEC</em>
            </div>
          ))}
        </div>
      )}
      {msg && <p className="gv-ctrl-msg">{msg}</p>}
    </div>
  )
}
