import { countermeasure, isLit, shieldFaces, type ShipView, type WeaponsView } from '../../../lib/telemetry'
import { Glyph, type GlyphName } from '../glyphs'
import { Holo } from '../holo/Holo'
import type { ShipKey } from '../link'
import { fireCockpitAction } from './action'
import { knownShip, pct } from './flight'
import type { Room, WCtx } from './types'
import { useFlash } from './useFlash'

type Keys = Map<string, ShipKey>

// Speed that fills the meter, in m/s.
const FULL_SPEED = 350

function MeterCol({ label, value, topText, tone = 'cyan' }: { label: string; value: number; topText: string; tone?: 'cyan' | 'amber' | 'green' }) {
  const clamped = Math.max(0, Math.min(1, value))
  return (
    <div className={`mf-vbar mf-vbar--${tone}`}>
      <small className="mf-vbar-top">{topText}</small>
      <div className="mf-vbar-track">
        <i style={{ height: `${Math.round(clamped * 100)}%` }} />
      </div>
      <span className="mf-vbar-lbl">{label}</span>
    </div>
  )
}

function Counts({ c, label, highlight }: { c: WCtx; label: string; highlight: boolean }) {
  const guns = c.v.weapons?.weapons ?? []
  return (
    <div className="mf-self-bars">
      <div>
        <small>DECOY</small>
        <b>{countermeasure(c.v, 'decoy') ?? 0}</b>
      </div>
      <div>
        <small>NOISE</small>
        <b>{countermeasure(c.v, 'noise') ?? 0}</b>
      </div>
      <div className={highlight ? 'is-ok' : undefined}>
        <small>{label}</small>
        <b>
          {guns.filter((x) => x.ready).length}/{guns.length}
        </b>
      </div>
    </div>
  )
}

export function SelfPage({ c, ship, room }: { c: WCtx; ship: ShipView; room: Room }) {
  const ins = ship.instruments
  const wpn = c.v.weapons
  return (
    <div className="mf-self">
      <div className="mf-self-top">
        <div className="mf-chip">
          <small>GIMBAL</small>
          <b>{wpn?.gimbalsLocked ? c.t('FIXED') : c.t('AUTO')}</b>
        </div>
        <div className="mf-chip">
          <small>{c.t('GROUP')}</small>
          <b>{wpn?.preset?.name || `G${(wpn?.preset?.index ?? 0) + 1}`}</b>
        </div>
      </div>

      <div className="mf-self-center">
        {room.w >= 240 && (
          <div className="mf-self-side">
            <MeterCol label="H2" value={ins?.hydrogen ?? 0} topText={`${pct(c, ins?.hydrogen ?? 0)}%`} />
            <MeterCol label="QT" value={ins?.quantum ?? 0} topText={`${pct(c, ins?.quantum ?? 0)}%`} tone="green" />
          </div>
        )}
        <div className="mf-self-core">
          <div className="mf-self-stats">
            <span>
              <b>{pct(c, ship.hull)}%</b>
              <small>{c.t('HULL')}</small>
            </span>
            {ship.shields && (
              <span>
                <b>{pct(c, ship.shields.level)}%</b>
                <small>{c.t('SHLD.')}</small>
              </span>
            )}
          </div>
          <div className="mf-self-holo">
            <Holo
              kind="ship"
              topDown
              health={ship.hull}
              faces={shieldFaces(ship)}
              hit={isLit(ship.annunciators?.hit)}
              spin={false}
              load={c.host.shipBytes}
              cls={ship.className ?? null}
              model={knownShip(c, ship.className)?.holo ?? null}
              glyph="g-hull"
            />
          </div>
        </div>
        {room.w >= 240 && (
          <div className="mf-self-side">
            <MeterCol label="SPD" value={Math.min(1, (ins?.speed ?? 0) / FULL_SPEED)} topText={c.f.num(ins?.speed ?? 0)} />
            <MeterCol label="BST" value={ins?.boost?.reserves ?? 0} topText={`${pct(c, ins?.boost?.reserves ?? 0)}%`} tone="amber" />
          </div>
        )}
      </div>

      <Counts c={c} label={c.t('WEAPONS')} highlight={!!wpn?.weapons.some((x) => x.ready)} />
    </div>
  )
}

export function PowerPage({ c, power, keys }: { c: WCtx; power: NonNullable<ShipView['power']>; keys: Keys }) {
  const systems = [
    { id: 'pwr', label: c.t('POWER PLANT'), on: power.powerplants, keyId: 'power', pips: power.powerplants ? 16 : 0, max: 19 },
    { id: 'wpn', label: c.t('WEAPONS'), on: power.weapons, keyId: 'weapons', pips: power.weapons ? 4 : 0, max: 6 },
    { id: 'thr', label: c.t('ENGINES'), on: power.engines, keyId: 'engines', pips: power.engines ? 6 : 0, max: 8 },
    { id: 'shld', label: c.t('SHLD.'), on: power.shield_generators, keyId: 'shields', pips: power.shield_generators ? 5 : 0, max: 6 },
  ]
  return (
    <div className="mf-pwr">
      {systems.map((s) => {
        const key = keys.get(s.keyId)
        return (
          <div key={s.id} className={`mf-pwr-col${s.on ? ' is-on' : ' is-off'}`}>
            <span className="mf-pwr-lbl">{s.label}</span>
            <strong className="mf-pwr-val">
              {s.pips}
              <small>/{s.max}</small>
            </strong>
            <div className="mf-pwr-bar">
              <i style={{ height: `${Math.round((s.pips / s.max) * 100)}%` }} />
            </div>
            <button type="button" className={`mf-pwr-btn${s.on ? ' is-on' : ''}`} disabled={!c.commands || !key?.ready} onClick={() => key?.press()}>
              {s.on ? 'ONLINE' : 'OFFLINE'}
            </button>
          </div>
        )
      })}
    </div>
  )
}

export function IfcsPage({ c, ship, assists, keys }: { c: WCtx; ship: ShipView; assists: NonNullable<ShipView['assists']>; keys: Keys }) {
  const rows: { id: string; label: string; on: boolean; keyId?: string }[] = [
    { id: 'coupled', label: c.t('COUPLED MODE'), on: !!assists.ifcs_coupled, keyId: 'decoupled' },
    { id: 'gsafe', label: 'G-SAFE', on: !!assists.ifcs_g_safe, keyId: 'gsafe' },
    { id: 'esp', label: 'ESP', on: !!assists.ifcs_esp, keyId: 'esp' },
    { id: 'prox', label: c.t('PROX ASSIST'), on: !!assists.ifcs_proximity_assist, keyId: 'proximity' },
    { id: 'cruise', label: c.t('CRUISE MODE'), on: !!assists.ifcs_cruise_mode },
    { id: 'limiter', label: c.t('SPEED LIMITER'), on: !!assists.ifcs_speed_limiter },
    { id: 'grav', label: c.t('GRAV. COMP'), on: !!assists.ifcs_gravity_compensation },
    { id: 'stab', label: c.t('STABILITY'), on: !!assists.ifcs_stability },
    { id: 'lights', label: c.t('HEADLIGHTS'), on: !!ship.lights, keyId: 'lights' },
  ]
  return (
    <div className="mf-ifcs">
      {rows.map((row) => {
        const key = row.keyId ? keys.get(row.keyId) : undefined
        return (
          <button
            key={row.id}
            type="button"
            className={`mf-ifcs-row${row.on ? ' is-on' : ''}`}
            disabled={!c.commands || !key?.ready}
            onClick={() => key?.press()}
          >
            <span>{row.label}</span>
            <i className="mf-pill" aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}

export function WeaponsPage({ c, weapons }: { c: WCtx; weapons: WeaponsView }) {
  return (
    <div className="mf-wpn">
      <div className="mf-wpn-head">
        <b>{weapons.preset.name || `${c.t('GROUP')} ${weapons.preset.index + 1}`}</b>
        <span className="mf-wpn-gim">{weapons.gimbalsLocked ? c.t('FIXED GIMBAL') : c.t('AUTO GIMBAL')}</span>
      </div>
      <ul className="mf-wpn-list">
        {weapons.weapons.slice(0, 6).map((w, idx) => (
          <li key={`${w.name}-${idx}`} className={w.ready ? 'is-ready' : ''}>
            <span>{w.name.replace(/^[A-Z]{3,4}_/, '').replace(/_/g, ' ')}</span>
            <b>{w.ready ? c.t('READY') : c.t('OFF')}</b>
          </li>
        ))}
      </ul>
      <Counts c={c} label={c.t('READY')} highlight />
    </div>
  )
}

const COMMS_ACTIONS: { id: string; glyph: GlyphName; label: string }[] = [
  { id: 'v_atc_request', glyph: 'g-atc', label: 'Call ATC' },
  { id: 'v_target_hail', glyph: 'g-hail', label: 'Hail' },
  { id: 'v_toggle_docking_request', glyph: 'g-dock', label: 'Docking' },
  { id: 'v_invoke_ping', glyph: 'g-beacon', label: 'Radar ping' },
  { id: 'v_open_all_doors', glyph: 'g-door-open', label: 'Open' },
  { id: 'v_close_all_doors', glyph: 'g-door', label: 'Close' },
  { id: 'v_lock_all_doors', glyph: 'g-lock', label: 'Lock' },
  { id: 'v_unlock_all_doors', glyph: 'g-unlock', label: 'Unlock' },
]

export function CommsPage({ c }: { c: WCtx }) {
  const [feedback, flash] = useFlash(2200)
  const fire = async (action: string) => {
    const res = await fireCockpitAction(c, action)
    flash(res.message)
  }
  return (
    <div className="mf-comms">
      <div className="mf-comms-grid">
        {COMMS_ACTIONS.map((a) => (
          <button key={a.id} type="button" className="mf-comms-btn" onClick={() => void fire(a.id)}>
            <Glyph name={a.glyph} size={16} />
            <span>{c.t(a.label)}</span>
          </button>
        ))}
      </div>
      {feedback && <p className="mf-comms-msg">{feedback}</p>}
    </div>
  )
}
