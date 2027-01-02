import { useEffect, useMemo, useRef, useState } from 'react'
import { RADAR_CEILING, shipOf, wrap360, type ShipView } from '../../../lib/telemetry'
import { createWarningTracker, evaluateWarnings, topThreat, type WarningId } from '../../../lib/warnings'
import { Glyph, type GlyphName } from '../glyphs'
import { fireCockpitAction } from './action'
import { Idle, pad3, pct } from './flight'
import { shipName } from './money'
import type { Room, WCtx } from './types'
import { useFlash } from './useFlash'

interface WheelAction {
  id: string
  group: 'comms' | 'flight' | 'doors' | 'modes' | 'emotes'
  label: string
  glyph: GlyphName
  careful?: boolean
}

const WHEEL_ACTIONS: WheelAction[] = [
  { id: 'v_atc_request', group: 'comms', label: 'Call ATC', glyph: 'g-atc' },
  { id: 'v_target_hail', group: 'comms', label: 'Hail target', glyph: 'g-hail' },
  { id: 'v_toggle_docking_request', group: 'comms', label: 'Docking', glyph: 'g-dock' },
  { id: 'v_invoke_ping', group: 'comms', label: 'Radar ping', glyph: 'g-beacon' },
  { id: 'toggle_contact', group: 'comms', label: 'Com-Link', glyph: 'g-radio' },
  { id: 'v_flightready', group: 'flight', label: 'Flight Ready', glyph: 'g-power' },
  { id: 'v_toggle_landing_system', group: 'flight', label: 'Gear', glyph: 'g-gear' },
  { id: 'v_vtol_toggle', group: 'flight', label: 'VTOL', glyph: 'g-vtol' },
  { id: 'v_ifcs_vector_decoupling_toggle', group: 'flight', label: 'Decoupled', glyph: 'g-decouple' },
  { id: 'v_lights', group: 'flight', label: 'Headlights', glyph: 'g-lights' },
  { id: 'v_open_all_doors', group: 'doors', label: 'Open', glyph: 'g-door-open' },
  { id: 'v_close_all_doors', group: 'doors', label: 'Close', glyph: 'g-door' },
  { id: 'v_lock_all_doors', group: 'doors', label: 'Lock', glyph: 'g-lock' },
  { id: 'v_unlock_all_doors', group: 'doors', label: 'Unlock', glyph: 'g-unlock' },
  { id: 'v_master_mode_cycle', group: 'modes', label: 'SCM / NAV', glyph: 'g-nav' },
  { id: 'v_weapon_gimbals_state_toggle', group: 'modes', label: 'Gimbals', glyph: 'g-gimbal' },
  { id: 'v_set_mining_mode', group: 'modes', label: 'Mining', glyph: 'g-drill' },
  { id: 'v_set_salvage_mode', group: 'modes', label: 'Salvage', glyph: 'g-salvage' },
  { id: 'toggleAttachHelmet', group: 'modes', label: 'Helmet', glyph: 'g-helmet' },
  { id: 'v_starmap', group: 'modes', label: 'Starmap', glyph: 'g-map' },
  { id: 'emote_wave', group: 'emotes', label: 'Wave', glyph: 'g-hand' },
  { id: 'emote_salute', group: 'emotes', label: 'Salute', glyph: 'g-person' },
  { id: 'emote_point', group: 'emotes', label: 'Point', glyph: 'g-crosshair' },
  { id: 'emote_cheer', group: 'emotes', label: 'Cheer', glyph: 'g-check' },
  { id: 'emote_clap', group: 'emotes', label: 'Clap', glyph: 'g-friends' },
  { id: 'emote_dance', group: 'emotes', label: 'Dance', glyph: 'g-pulse' },
]

const GROUPS: [WheelAction['group'], string][] = [
  ['comms', 'Comms'],
  ['flight', 'Flight'],
  ['doors', 'Doors'],
  ['modes', 'Modes'],
  ['emotes', 'Emotes'],
]

export function ShipWheel({ c }: { c: WCtx; room: Room }) {
  const [group, setGroup] = useState<WheelAction['group']>('comms')
  const [autoPing, setAutoPing] = useState(false)
  const [msg, flash] = useFlash(2400)
  const inQt = c.v.ship?.quantum?.state === 'traveling'

  // `c` changes on every frame. As a dependency, it would restart the 10 s timer before it fires.
  const latest = useRef(c)
  useEffect(() => {
    latest.current = c
  }, [c])

  useEffect(() => {
    if (!autoPing || inQt || !c.v.aboard) return
    const id = setInterval(() => {
      void fireCockpitAction(latest.current, 'v_invoke_ping')
    }, 10_000)
    return () => clearInterval(id)
  }, [autoPing, inQt, c.v.aboard])

  const trigger = async (act: string) => {
    const res = await fireCockpitAction(c, act)
    flash(res.message)
  }

  const locate = async () => {
    const res = await c.host.sendShowLocation?.()
    flash(res ? c.t(res.message) : c.t('Enable keybinds in Settings'))
  }

  const list = WHEEL_ACTIONS.filter((a) => a.group === group)

  return (
    <div className="wd-wheel">
      <div className="wd-wheel-tabs">
        {GROUPS.map(([g, name]) => (
          <button key={g} type="button" className={group === g ? 'is-on' : undefined} onClick={() => setGroup(g)}>
            {c.t(name)}
          </button>
        ))}
        <button
          type="button"
          className={`wd-ap${autoPing ? ' is-go' : ''}`}
          title={c.t('Radar ping every 10s (paused in Quantum)')}
          onClick={() => setAutoPing((v) => !v)}
        >
          <Glyph name="g-beacon" size={12} /> {autoPing ? '10s' : 'AUTO'}
        </button>
      </div>
      <div className="wd-wheel-grid">
        {list.map((a) => (
          <button key={a.id} type="button" className="wd-wheel-btn" onClick={() => void trigger(a.id)}>
            <Glyph name={a.glyph} size={16} />
            <span>{c.t(a.label)}</span>
          </button>
        ))}
        {group === 'comms' && (
          <button type="button" className="wd-wheel-btn" onClick={() => void locate()}>
            <Glyph name="g-pin" size={16} />
            <span>{c.t('Position')}</span>
          </button>
        )}
      </div>
      {msg && <p className="wd-wheel-msg">{msg}</p>}
    </div>
  )
}

const THREAT_GLYPH: Partial<Record<WarningId, GlyphName>> = {
  incoming: 'g-missile',
  lock: 'g-missile',
  shields: 'g-noshield',
  oxygen: 'g-helmet',
  overdose: 'g-skull',
}

export function ThreatBanner({ c }: { c: WCtx; room: Room }) {
  const tracker = useRef(createWarningTracker())
  const active = useMemo(
    () =>
      evaluateWarnings(c.v, c.party, tracker.current, {
        lowFly: !!c.host.warnPrefs?.lowFly,
        rrrCheck: c.host.warnPrefs?.rrrCheck !== false,
      }),
    [c.v, c.party, c.host.warnPrefs?.lowFly, c.host.warnPrefs?.rrrCheck],
  )
  const threat = topThreat(active)
  if (!threat) {
    return (
      <div className="wd-threat is-ok">
        <Glyph name="g-check" size={16} />
        <span>{c.v.aboard ? c.t('SYSTEMS NOMINAL') : c.t('SUIT NOMINAL')}</span>
      </div>
    )
  }
  return (
    <div className={`wd-threat is-${threat.level}`} role="alert">
      <Glyph name={THREAT_GLYPH[threat.id] ?? 'g-danger'} size={18} />
      <strong>{c.t(threat.label)}</strong>
      {active.length > 1 && <span className="wd-threat-more">+{active.length - 1}</span>}
    </div>
  )
}

const EVENT_LABEL: Record<string, string> = {
  contract: 'Contract accepted',
  complete: 'Contract complete',
  failed: 'Contract failed',
  withdrawn: 'Contract withdrawn',
  blueprint: 'Blueprint received',
  kill: 'Ship destroyed',
  lost: 'Ship lost',
  invite: 'Party invite',
  atc: 'ATC call logged',
}

export function EventLog({ c }: { c: WCtx; room: Room }) {
  const events = c.party?.events ?? []
  if (!events.length) return <Idle glyph="g-file" />
  return (
    <ul className="wd-evlog">
      {events.slice(0, 12).map((e, i) => {
        const tm = new Date(e.at).toLocaleTimeString(c.loc, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        return (
          <li key={`${e.at}-${i}`} className={`wd-ev wd-ev--${e.kind}`}>
            <time>{tm}</time>
            <span>
              {[EVENT_LABEL[e.kind] && c.t(EVENT_LABEL[e.kind]), e.kind === 'kill' || e.kind === 'lost' ? shipName(c, e.text) : e.text]
                .filter(Boolean)
                .join(': ')}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function gearText(ship: ShipView, forgotten: boolean): string {
  if (ship.landed) return 'LANDED'
  if (forgotten) return 'RETRACT!'
  return ship.gear === 'deployed' ? 'DOWN' : 'UP'
}

function heightOf(ship: ShipView, ins: NonNullable<ShipView['instruments']>): number | null {
  if (ship.landed) return 0
  return ins.radarAltitude > 0 && ins.radarAltitude < RADAR_CEILING ? ins.radarAltitude : ins.altitude
}

export function BasicsStrip({ c }: { c: WCtx; room: Room }) {
  const ship = shipOf(c.v)
  const ins = ship?.instruments
  if (!ship || !ins) return <Idle glyph="g-speed" />
  const alt = heightOf(ship, ins)
  const gearWarn = !ship.landed && (ship.gear === 'deployed' || ship.gear === 'deploying') && ins.radarAltitude >= 30
  const cells: [string, string, boolean?][] = [
    ['SPD', `${c.f.num(ins.speed)} m/s`],
    ['ALT', alt !== null ? `${c.f.num(alt)} m` : '—'],
    ['HDG', `${pad3(wrap360(ins.heading))}°`],
    ['VSI', `${ins.vsi > 0 ? '+' : ''}${c.f.num(ins.vsi, 1)}`],
    ['G', ins.g ? `${c.f.num(ins.g.current, 1)}G` : '—', (ins.g?.current ?? 0) >= 6],
    ['H2', ins.hydrogen !== null ? `${pct(c, ins.hydrogen)}%` : '—', (ins.hydrogen ?? 1) < 0.2],
    ['BST', `${pct(c, ins.boost.reserves)}%`, ins.boost.reserves < 0.25],
    ['MODE', ship.masterMode === 'navigation' ? 'NAV' : 'SCM'],
    ['GEAR', gearText(ship, gearWarn), gearWarn],
  ]
  return (
    <div className="wd-strip">
      {cells.map(([lbl, val, bad]) => (
        <div key={lbl} className={`wd-strip-cell${bad ? ' is-bad' : ''}`}>
          <small>{lbl}</small>
          <b>{val}</b>
        </div>
      ))}
    </div>
  )
}
