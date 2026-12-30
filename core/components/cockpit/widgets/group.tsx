// Read from Game.log. Only the game itself can answer an invite.
import { useEffect, useState } from 'react'
import type { Party } from '../../../lib/party'
import { Stat } from '../dials'
import { Glyph } from '../glyphs'
import { Fit, type FitItem } from './fit'
import { Idle } from './flight'
import type { Room, WCtx } from './types'

// A press copies the name, to paste in the game's search.
function Mate({ c, name, ship }: { c: WCtx; name: string; ship?: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setDone(false), 1400)
    return () => clearTimeout(id)
  }, [done])
  const inner = (
    <>
      <Glyph name={done ? 'g-check' : ship ? 'g-seat' : 'g-person'} className="dk-ico" />
      <span className="wd-mate-id">
        <b>{done ? c.t('Copied') : name}</b>
        {ship && <small>{ship}</small>}
      </span>
    </>
  )
  const copy = c.host.copy
  if (!copy) return <div className="wd-mate">{inner}</div>
  return (
    <button type="button" className="wd-mate" title={c.t('Copy the nickname')} onClick={() => void copy(name).then((ok) => ok && setDone(true))}>
      {inner}
    </button>
  )
}

function Invite({ c, from, room }: { c: WCtx; from: string; room: Room }) {
  return (
    <div className="wd-invite" role="alert">
      <Glyph name="g-group" className="dk-ico" />
      <strong>{from}</strong>
      <span>{c.t('invites you')}</span>
      {room.tier !== 's' && room.h > 90 && <small>{c.t('Answer in the game')}</small>}
    </div>
  )
}

const hours = (p: Party) => (p.since ? Math.max(0, (Date.now() - p.since) / 1000) : null)

export function Group({ c, room }: { c: WCtx; room: Room }) {
  const p = c.party
  if (p?.invite) return <Invite c={c} from={p.invite.from} room={room} />
  if (!p || (!p.grouped && !p.seen.length)) return <Idle glyph="g-group" />
  const near = <Stat glyph="g-group" value={p.grouped ? `+${p.near}` : '—'} lv={p.grouped ? 'good' : 'off'} />
  if (room.tier === 's' || room.h < 90) return near
  const since = hours(p)
  const known = new Set(p.seen.map((x) => x.name))
  const mates: FitItem[] = p.seen.map((x, i) => ({ key: x.name, rank: 9 - i, node: <Mate c={c} name={x.name} ship={x.ship} /> }))
  if (p.invitedBy && !known.has(p.invitedBy)) mates.unshift({ key: p.invitedBy, rank: 10, node: <Mate c={c} name={p.invitedBy} /> })
  return (
    <div className="wd-stack wd-stack--group">
      <div className="wd-head-row">
        {near}
        {since !== null && <Stat glyph="g-clock" value={c.f.dur(since)} lv="off" />}
      </div>
      {mates.length ? (
        <Fit cell={[150, 34]} gap={4} items={mates} />
      ) : (
        <p className="wd-note">{c.t('Nicknames appear when someone invites you or you board their ship.')}</p>
      )}
    </div>
  )
}
