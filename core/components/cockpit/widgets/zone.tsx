import { useMemo } from 'react'
import { aroundOf, dropsOf, missionOf } from '../../../lib/known'
import { Glyph, type GlyphName } from '../glyphs'
import { Idle } from './flight'
import type { Room, WCtx } from './types'

const MAX_STARS = 5
const SIDE = [290, 210] as const

type Safety = 'safe' | 'watched' | 'lawless' | 'open' | 'unknown'
const SAFETY: Record<Safety, { glyph: GlyphName; title: string; text: string }> = {
  safe: { glyph: 'g-peace', title: 'Armistice: safe zone', text: 'Weapons are disabled for everyone' },
  watched: { glyph: 'g-radar', title: 'Combat possible', text: 'Monitored area: crimes are reported' },
  lawless: { glyph: 'g-danger', title: 'Hostile: no law here', text: 'Not monitored: attacks go unpunished' },
  open: { glyph: 'g-danger', title: 'Combat possible', text: 'No armistice here: stay alert' },
  unknown: { glyph: 'g-map', title: 'Unknown zone', text: 'The game has not sent your location yet' },
}

function safetyOf(loc: { armistice: boolean } | null, monitored: boolean | null | undefined): Safety {
  if (!loc) return 'unknown'
  if (loc.armistice) return 'safe'
  if (monitored == null) return 'open'
  return monitored ? 'watched' : 'lawless'
}

export function Zone({ c, room }: { c: WCtx; room: Room }) {
  const p = c.v.player
  const path = p?.location?.path.join('|') ?? ''
  const around = useMemo(() => aroundOf(path ? path.split('|') : [], c.bundle?.places, c.bundle?.missions), [path, c.bundle?.places, c.bundle?.missions])
  const title = p?.contract?.title
  const mission = useMemo(() => missionOf(c.bundle?.missions, title), [c.bundle?.missions, title])
  if (!p) return <Idle glyph="g-peace" />
  const loc = p.location
  const safety = safetyOf(loc, c.party?.monitored)
  const say = SAFETY[safety]
  const wanted = p.crimeStat > 0
  const crime = (
    <div className={`zn-crime${wanted ? ' is-wanted' : ''}`} role="meter" aria-label="CrimeStat" aria-valuenow={p.crimeStat} aria-valuemax={MAX_STARS}>
      <small>CrimeStat</small>
      <b>{p.crimeStat}</b>
    </div>
  )
  const roomy = room.h >= 84 && room.w >= 170
  const banner = (
    <div className={`zn-state zn-state--${safety}`} title={c.t(say.title)}>
      <Glyph name={say.glyph} size={roomy ? 30 : 20} />
      {room.w >= 110 && (
        <span>
          <strong>{c.t(say.title)}</strong>
          {roomy && <small>{c.t(say.text)}</small>}
        </span>
      )}
    </div>
  )
  if (room.h < 64 || room.w < 190)
    return (
      <div className="zn zn--small">
        {banner}
        {wanted && crime}
      </div>
    )

  const enemies = mission?.enemies
  const known = room.w >= SIDE[0] - 60 && room.h >= SIDE[1]
  return (
    <div className="zn">
      {banner}
      <div className="zn-law">
        <Glyph name="g-law" size={16} />
        <strong>{loc?.jurisdiction ?? c.t('No jurisdiction')}</strong>
        {c.party?.private && (
          <span className="zn-private">
            <Glyph name="g-lock" size={13} /> {c.t('Private property')}
          </span>
        )}
        {crime}
      </div>
      {known && (
        <div className="zn-known">
          {enemies && (
            <p className="is-contract">
              <Glyph name="g-crosshair" size={13} />
              <span data-clip>
                <b>{c.t('Your contract')}</b> {enemies.min === enemies.max ? enemies.max : `${enemies.min}–${enemies.max}`} {enemies.faction ?? c.t('hostiles')}
                {enemies.ships.length > 0 && <small>{enemies.ships.slice(0, 3).join(', ')}</small>}
              </span>
            </p>
          )}
          {around.hostiles.slice(0, room.h >= 280 ? 3 : 1).map((h) => (
            <p key={h.faction ?? ''}>
              <Glyph name="g-danger" size={13} />
              <span data-clip>
                <b>{h.faction ?? c.t('Unnamed hostiles')}</b> {h.contracts === 1 ? c.t('1 contract') : c.t('{n} contracts', { n: h.contracts })}
                {h.ships.length > 0 && <small>{h.ships.slice(0, 3).join(', ')}</small>}
              </span>
            </p>
          ))}
          {around.ores.length > 0 && (
            <p>
              <Glyph name="g-drill" size={13} />
              <span data-clip>
                <b>{c.t('Ores')}</b> {around.ores.slice(0, 6).join(', ')}
              </span>
            </p>
          )}
          {(around.hostiles.length > 0 || around.ores.length > 0) && (
            <small className="zn-from">
              {around.exact || !around.system
                ? c.t('Known for this place, not detected live')
                : c.t('Known for {system}, not detected live', { system: around.system })}
            </small>
          )}
        </div>
      )}
    </div>
  )
}

export function Drops({ c, room }: { c: WCtx; room: Room }) {
  const title = c.v.player?.contract?.title ?? c.party?.contracts?.[0]?.title
  const mission = useMemo(() => missionOf(c.bundle?.missions, title), [c.bundle?.missions, title])
  if (!title || !c.bundle?.missions) return <Idle glyph="g-blueprint" />
  const drops = mission ? dropsOf(mission, c.bundle.blueprints, c.session?.owned ?? []) : []
  if (!drops.length)
    return (
      <div className="dr dr--none">
        <p className="wd-note">{mission ? c.t('This contract gives no blueprint.') : c.t('This contract is not in the data.')}</p>
      </div>
    )
  const each = `${c.f.num(100 / drops.length, drops.length > 10 ? 1 : 0)} %`
  const has = drops.filter((d) => d.has).length
  const edit = c.host.sessionEdit
  // The missing ones matter most.
  const list = [...drops].sort((a, b) => Number(a.has) - Number(b.has))
  const rows = Math.max(0, Math.floor((room.h - 64) / 27))
  const shown = list.slice(0, list.length > rows ? Math.max(0, rows - 1) : rows)
  return (
    <div className="dr">
      <div className="dr-head">
        <b>≈ {each}</b>
        {room.w >= 190 && <span>{c.t('each')}</span>}
        <small>{room.w >= 190 ? c.t('{n} of {max} owned', { n: has, max: drops.length }) : `${has}/${drops.length}`}</small>
      </div>
      {room.h >= 60 && (
        <div className="dr-bar" aria-hidden="true">
          {list.length <= 40 && list.map((d) => <i key={d.name} className={d.has ? 'is-on' : undefined} />)}
        </div>
      )}
      <ul>
        {shown.map((d) => (
          <li key={d.name} className={d.has ? 'is-owned' : undefined}>
            <button
              type="button"
              disabled={!edit}
              aria-pressed={d.has}
              title={d.has ? c.t('Owned') : c.t('Mark as owned')}
              onClick={() => edit?.({ do: 'own', name: d.name, on: !d.has })}
            >
              <Glyph name={d.has ? 'g-check' : 'g-blueprint'} size={13} />
              <span>{d.shown}</span>
            </button>
          </li>
        ))}
        {rows > 0 && shown.length < list.length && <li className="dr-more">+{list.length - shown.length}</li>}
      </ul>
    </div>
  )
}
