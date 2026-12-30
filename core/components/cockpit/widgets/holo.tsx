import type { Placed } from '../../../lib/board'
import { loadout, moduleLabel } from '../../../lib/gear'
import { BODY_PARTS, type BodyPart } from '../../../lib/party'
import { isLit, shieldFaces, shipOf } from '../../../lib/telemetry'
import { lvOf, Stat } from '../dials'
import { Glyph } from '../glyphs'
import { Holo } from '../holo/Holo'
import { Fit } from './fit'
import { Idle, knownShip, pct } from './flight'
import type { Room, WCtx } from './types'

export function ShipHolo({ c, it, room }: { c: WCtx; it: Placed; room: Room }) {
  const ship = shipOf(c.v)
  if (!ship) return <Idle glyph="g-hull" />
  const known = knownShip(c, ship.className)
  const faces = shieldFaces(ship)
  const qt = ship.quantum
    ? {
        state: ship.quantum.state,
        spool: ship.quantum.spool,
        calibration: ship.quantum.calibration,
        nav: ship.masterMode === 'navigation',
      }
    : ship.masterMode === 'navigation'
      ? { state: ship.spooled ? 'ready' : 'spooling', spool: ship.spooled ? 1 : 0.4, calibration: 0, nav: true }
      : null
  const inQt = qt && (qt.state === 'traveling' || qt.state === 'spooling' || qt.state === 'aligning')

  const holo = (
    <Holo
      kind="ship"
      health={ship.hull}
      faces={faces}
      hit={isLit(ship.annunciators?.hit)}
      spin={it.look?.spin ?? true}
      quantum={qt}
      load={c.host.shipBytes}
      cls={ship.className ?? null}
      model={known?.holo ?? null}
      glyph="g-hull"
    />
  )
  if (room.tier === 's') return holo
  return (
    <div className={`wd-holo${inQt ? ` is-qt-${qt.state}` : ''}`}>
      {holo}
      {inQt && (
        <div className="wd-qt-pill">
          <Glyph name="g-quantum" size={13} />
          <span>{qt.state === 'traveling' ? c.t('QUANTUM') : qt.state === 'aligning' ? c.t('ALIGNMENT') : c.t('QT CHARGING')}</span>
          {ship.quantum?.destination && <em>{ship.quantum.destination}</em>}
          {ship.quantum?.eta != null && <b>{c.f.dur(ship.quantum.eta)}</b>}
        </div>
      )}
      <div className="wd-holo-figs">
        <Stat glyph="g-hull" value={pct(c, ship.hull)} unit="%" lv={ship.hull === null ? 'ink' : lvOf(ship.hull, 0.5, 0.25)} />
        {ship.shields && <Stat glyph="g-shield" value={pct(c, ship.shields.level)} unit="%" lv={lvOf(ship.shields.level)} />}
      </div>
    </div>
  )
}

// By medical bed tier, from none to T3.
const RED = [0, 1, 0.8, 0.55]

const partName = (t: WCtx['t']): Record<BodyPart, string> => ({
  head: t('Head'),
  torso: t('Torso'),
  leftArm: t('Left arm'),
  rightArm: t('Right arm'),
  leftLeg: t('Left leg'),
  rightLeg: t('Right leg'),
})

export function BodyHolo({ c, it, room }: { c: WCtx; it: Placed; room: Room }) {
  const vit = c.v.player?.vitals
  if (!vit) return <Idle glyph="g-person" />
  const health = vit.health?.ratio ?? null
  const wounds = c.party?.wounds ?? []
  const red = BODY_PARTS.map((p) => RED[wounds.find((w) => w.part === p)?.tier ?? 0] ?? 0)
  const env = c.v.player?.env
  const helmetWhere = c.party?.helmetWhere ?? 'on'
  const choking = !!env && !env.breathable && !c.v.aboard && (helmetWhere !== 'on' || (vit.oxygen?.ratio ?? 1) < 0.2)
  const load = loadout(c.party?.gear)
  const handSlot = load?.slots.find((x) => x.held)
  const handName = handSlot ? (c.bundle?.gear?.[handSlot.cls.toLowerCase()] ?? handSlot.cls.split('_').slice(0, 3).join(' ')) : null
  const mod = moduleLabel(handSlot?.parts)
  const gear = {
    helmet: helmetWhere,
    armor: {
      undersuit: load?.undersuit ?? null,
      helmet: load?.armor.helmet?.cls ?? null,
      torso: load?.armor.torso?.cls ?? null,
      arms: load?.armor.arms?.cls ?? null,
      legs: load?.armor.legs?.cls ?? null,
      backpack: load?.backpack?.cls ?? null,
    },
    weapons: (load?.slots ?? []).map((s) => ({ slot: s.slot, cls: s.cls, held: s.held })),
  }

  const holo = (
    <Holo
      kind="body"
      body={c.host.bodyUrl}
      health={health}
      faces={null}
      hit={false}
      spin={it.look?.spin ?? true}
      wounds={red}
      alarm={choking || (health !== null && health < 0.25)}
      gear={gear}
      glyph="g-person"
    />
  )
  // The smallest size only shows the figure once it matters.
  if (health === null || (room.tier === 's' && health >= 0.5)) return holo
  const names = partName(c.t)
  const listed = room.tier !== 's' && wounds.length > 0
  return (
    <div className={`wd-holo${listed ? ' wd-holo--hurt' : ''}${choking ? ' wd-holo--alarm' : ''}`} style={{ '--n': Math.min(3, wounds.length) }}>
      {holo}
      {room.tier === 'l' && (handName || helmetWhere !== 'on') && (
        <div className="wd-pilot-kit">
          {helmetWhere !== 'on' && (
            <span className={`wd-kit-tag${choking ? ' is-bad' : ''}`}>
              <Glyph name="g-helmet" size={12} /> {helmetWhere === 'hook' ? c.t('Hip') : helmetWhere === 'hand' ? c.t('In hand') : c.t('No helmet')}
            </span>
          )}
          {handName && (
            <span className="wd-kit-tag is-on">
              <Glyph name="g-weapon" size={12} /> {handName}
              {mod ? ` · ${mod}` : ''}
            </span>
          )}
        </div>
      )}
      {listed && (
        <Fit
          cell={[84, 18]}
          gap={3}
          items={wounds.map((w) => ({
            key: w.part,
            rank: 3 - w.tier,
            node: (
              <div className="wd-wound">
                <b>T{w.tier}</b>
                <span>{names[w.part]}</span>
              </div>
            ),
          }))}
        />
      )}
      <div className="wd-holo-figs">
        <Stat glyph="g-heart" value={pct(c, health)} unit="%" lv={lvOf(health, 0.5, 0.25)} />
      </div>
    </div>
  )
}
