import { useState } from 'react'
import type { SocialBeacon, SocialSnapshot } from '../../../lib/social'
import { shipOf } from '../../../lib/telemetry'
import { Glyph } from '../glyphs'
import { useSocial } from './socialStore'
import type { Room, WCtx } from './types'
import { useFlash } from './useFlash'

export { useSocial } from './socialStore'

type SocialTab = 'friends' | 'notifs' | 'beacons'
type Act = (payload: Record<string, unknown>) => Promise<void>

const BEACONS: [SocialBeacon['kind'], string][] = [
  ['medical', 'Medical'],
  ['combat', 'Backup'],
  ['mining', 'Mining'],
  ['fuel', 'Fuel'],
]

interface FriendsTabProps {
  c: WCtx
  snap: SocialSnapshot
  code: string
  act: Act
  say: (text: string) => void
  addCode: string
  setAddCode: (code: string) => void
}

function FriendsTab({ c, snap, code, act, say, addCode, setAddCode }: FriendsTabProps) {
  const [copied, flashCopied] = useFlash<boolean>(1600)

  const sendAdd = async () => {
    const targetCode = addCode.trim().toUpperCase()
    if (!targetCode) return
    await act({ action: 'friend_request', targetCode })
    setAddCode('')
    say(c.t('Request sent'))
  }
  const copyCode = () => {
    void c.host.copy?.(code).then((ok) => ok && flashCopied(true))
  }

  return (
    <div className="wd-soc-body">
      <div className="wd-soc-code">
        <button type="button" className="wd-soc-mycode" onClick={copyCode} title={c.t('Copy your friend code')}>
          <span>{copied ? c.t('CODE COPIED') : code}</span>
          <Glyph name={copied ? 'g-check' : 'g-copy'} size={12} />
        </button>
        <div className="wd-soc-add">
          <input
            value={addCode}
            onChange={(e) => setAddCode(e.target.value)}
            placeholder="CIT-XXXX-XXXX"
            onKeyDown={(e) => e.key === 'Enter' && void sendAdd()}
          />
          <button type="button" onClick={() => void sendAdd()} title={c.t('Add friend')}>
            <Glyph name="g-plus" size={12} />
          </button>
        </div>
      </div>
      <ul className="wd-soc-list">
        {snap.friends.map((f) => (
          <li key={f.code} className={f.online ? 'is-on' : 'is-off'}>
            <i className="wd-soc-dot" />
            <div className="wd-soc-who">
              <b>{f.handle}</b>
              <small>{f.online ? [f.ship, f.location].filter(Boolean).join(' · ') || c.t('Online') : c.t('Offline')}</small>
            </div>
            {f.online && (
              <button type="button" className="wd-soc-act" onClick={() => void act({ action: 'party_invite', targetCode: f.code })}>
                {c.t('Invite')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function InvitesTab({ c, snap, act }: { c: WCtx; snap: SocialSnapshot; act: Act }) {
  return (
    <div className="wd-soc-body">
      {!snap.requests.length && !snap.invites.length && <p className="wd-note">{c.t('No pending requests or invites.')}</p>}
      {snap.requests.map((r) => (
        <div key={r.id} className="wd-soc-notif">
          <div>
            <small>{c.t('FRIEND REQUEST')}</small>
            <b>{r.fromHandle}</b>
          </div>
          <div className="wd-soc-btns">
            <button type="button" className="is-ok" onClick={() => void act({ action: 'friend_respond', id: r.id, accept: true })}>
              {c.t('Accept')}
            </button>
            <button type="button" onClick={() => void act({ action: 'friend_respond', id: r.id, accept: false })}>
              {c.t('Decline')}
            </button>
          </div>
        </div>
      ))}
      {snap.invites.map((inv) => (
        <div key={inv.id} className="wd-soc-notif is-party">
          <div>
            <small>{c.t('PARTY INVITE')}</small>
            <b>{inv.fromHandle}</b>
          </div>
          <div className="wd-soc-btns">
            <button type="button" className="is-ok" onClick={() => void act({ action: 'party_respond', id: inv.id, accept: true })}>
              {c.t('Join')}
            </button>
            <button type="button" onClick={() => void act({ action: 'party_respond', id: inv.id, accept: false })}>
              {c.t('No')}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

function BeaconsTab({ c, snap, code, act, onSend }: { c: WCtx; snap: SocialSnapshot; code: string; act: Act; onSend: (kind: SocialBeacon['kind']) => void }) {
  return (
    <div className="wd-soc-body">
      <div className="wd-soc-bbar">
        {BEACONS.map(([kind, label]) => (
          <button key={kind} type="button" onClick={() => onSend(kind)}>
            + {c.t(label)}
          </button>
        ))}
      </div>
      <ul className="wd-soc-list">
        {snap.beacons.map((b) => (
          <li key={b.id} className="is-on">
            <div className="wd-soc-who">
              <b>
                [{b.kind.toUpperCase()}] {b.fromHandle}
              </b>
              <small>
                {b.location}
                {b.note ? ` · ${b.note}` : ''}
              </small>
            </div>
            {b.fromCode !== code && (
              <button type="button" className="wd-soc-act" onClick={() => void act({ action: 'beacon_offer', id: b.id })}>
                {c.t('Help')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Friends({ c }: { c: WCtx; room: Room }) {
  const [tab, setTab] = useState<SocialTab>('friends')
  const [addCode, setAddCode] = useState('')
  const [msg, say] = useFlash(2500)

  const handle = c.v.player?.name ?? c.party?.handle ?? 'Pilot'
  const shard = c.party?.shard ?? c.v.game?.perf?.shard ?? null
  const ship = shipOf(c.v)?.name ?? null
  const location = c.v.player?.location?.path.at(-1) ?? null
  const { snap, code, act } = useSocial(c.host.site, handle, shard, ship, location, !!c.host.site, c.host.socialPost)
  const notifCount = snap.requests.length + snap.invites.length

  const sendBeacon = async (kind: SocialBeacon['kind']) => {
    await act({ action: 'beacon_create', kind, location: location ?? 'Current sector' })
    say(c.t('Beacon sent to your server'))
  }

  return (
    <div className="wd-soc">
      <div className="wd-soc-tabs">
        <button type="button" className={tab === 'friends' ? 'is-on' : undefined} onClick={() => setTab('friends')}>
          <Glyph name="g-friends" size={12} /> {c.t('Friends')} ({snap.friends.filter((f) => f.online).length})
        </button>
        <button type="button" className={tab === 'notifs' ? 'is-on' : undefined} onClick={() => setTab('notifs')}>
          <Glyph name="g-bell" size={12} /> {c.t('Invites')} {notifCount > 0 && <b className="wd-soc-badge">{notifCount}</b>}
        </button>
        <button type="button" className={tab === 'beacons' ? 'is-on' : undefined} onClick={() => setTab('beacons')}>
          <Glyph name="g-beacon" size={12} /> {c.t('Beacons')} ({snap.beacons.length})
        </button>
      </div>

      {tab === 'friends' && <FriendsTab c={c} snap={snap} code={code} act={act} say={say} addCode={addCode} setAddCode={setAddCode} />}
      {tab === 'notifs' && <InvitesTab c={c} snap={snap} act={act} />}
      {tab === 'beacons' && <BeaconsTab c={c} snap={snap} code={code} act={act} onSend={(kind) => void sendBeacon(kind)} />}
      {msg && <p className="wd-wheel-msg">{msg}</p>}
    </div>
  )
}

export function OverlaySocialBanner({
  snap,
  onRespondFriend,
  onRespondInvite,
  interactive,
  t,
}: {
  snap: SocialSnapshot
  onRespondFriend: (id: string, accept: boolean) => void
  onRespondInvite: (id: string, accept: boolean) => void
  interactive: boolean
  t: (s: string) => string
}) {
  const [dismissed, setDismissed] = useState<string | null>(null)
  const inv = snap.invites[0]
  const req = snap.requests[0]
  const curId = inv?.id ?? req?.id ?? null
  // Friend requests wait until the overlay is interactive. Party invites always show.
  if (!curId || dismissed === curId || (!inv && !interactive)) return null
  return (
    <div className="ov-notif" role="status" aria-live="polite">
      <Glyph name={inv ? 'g-group' : 'g-friends'} size={20} />
      <div className="ov-notif-body">
        <small>{inv ? t('PARTY INVITE') : t('FRIEND REQUEST')}</small>
        <strong>{inv ? inv.fromHandle : req!.fromHandle}</strong>
      </div>
      {interactive ? (
        <div className="ov-notif-acts">
          <button type="button" className="is-ok" onClick={() => (inv ? onRespondInvite(inv.id, true) : onRespondFriend(req!.id, true))}>
            {t('Accept')}
          </button>
          <button type="button" onClick={() => (inv ? onRespondInvite(inv.id, false) : onRespondFriend(req!.id, false))}>
            {t('Decline')}
          </button>
        </div>
      ) : (
        <span className="ov-notif-hint">{t('Open overlay')}</span>
      )}
      <button type="button" className="ov-notif-close" aria-label={t('Close')} onClick={() => setDismissed(curId)}>
        ×
      </button>
    </div>
  )
}
