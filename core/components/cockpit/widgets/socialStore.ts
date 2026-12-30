import { useEffect, useState } from 'react'
import { demoSocial, myFriendCode, socialCall, type SocialBeacon, type SocialDanger, type SocialFriend, type SocialSnapshot } from '../../../lib/social'
import { readStoredJson, writeStored } from '../../../lib/storage'

const LOCAL_KEY = 'cit.social.local'
const DANGER_TTL = 20 * 60_000
const BEACON_TTL = 30 * 60_000

const isPreviewMode = () =>
  typeof window !== 'undefined' &&
  (window.location.pathname.includes('preview') || window.location.pathname.includes('/companion') || window.location.search.includes('window=lab'))

function emptySocial(): SocialSnapshot {
  return { code: myFriendCode(), friends: [], requests: [], invites: [], party: [], beacons: [], dangers: [] }
}

function loadInitialSocial(): SocialSnapshot {
  if (isPreviewMode()) return demoSocial()
  const saved = readStoredJson<Partial<SocialSnapshot> | null>(LOCAL_KEY, null)
  if (!saved) return emptySocial()
  const now = Date.now()
  const listOf = <T>(x: T[] | undefined): T[] => (Array.isArray(x) ? x : [])
  return {
    code: myFriendCode(),
    friends: listOf(saved.friends),
    requests: listOf(saved.requests),
    invites: listOf(saved.invites),
    party: listOf(saved.party),
    beacons: listOf(saved.beacons).filter((b) => now - b.at < BEACON_TTL),
    dangers: listOf(saved.dangers).filter((d) => now - d.at < DANGER_TTL),
  }
}

let sharedSnap: SocialSnapshot | null = null
const listeners = new Set<(next: SocialSnapshot) => void>()

function getSnap(): SocialSnapshot {
  if (!sharedSnap) sharedSnap = loadInitialSocial()
  return sharedSnap
}

function setSharedSnap(updater: SocialSnapshot | ((cur: SocialSnapshot) => SocialSnapshot)) {
  const cur = getSnap()
  const next = typeof updater === 'function' ? updater(cur) : updater
  sharedSnap = next
  if (!isPreviewMode()) writeStored(LOCAL_KEY, JSON.stringify(next))
  for (const fn of listeners) fn(next)
}

interface Sender {
  code: string
  handle: string
  shard: string | null
  location: string | null
}

function acceptFriend(cur: SocialSnapshot, id: unknown, accept: boolean, shard: string | null): SocialSnapshot {
  const req = cur.requests.find((r) => r.id === id)
  const requests = cur.requests.filter((r) => r.id !== id)
  if (!accept || !req || cur.friends.some((f) => f.code === req.fromCode)) return { ...cur, requests }
  const friend: SocialFriend = { code: req.fromCode, handle: req.fromHandle, online: true, ship: null, location: null, shard, inParty: false }
  return { ...cur, requests, friends: [friend, ...cur.friends] }
}

function offerHelp(beacon: SocialBeacon, me: Sender): SocialBeacon {
  if (beacon.helpers.some((h) => h.code === me.code)) return beacon
  return { ...beacon, helpers: [...beacon.helpers, { code: me.code, handle: me.handle, accepted: false }] }
}

function applyLocally(cur: SocialSnapshot, payload: Record<string, unknown>, me: Sender): SocialSnapshot {
  const now = Date.now()
  const place = String(payload.location || me.location || 'Current sector')
  switch (payload.action) {
    case 'friend_respond':
      return acceptFriend(cur, payload.id, !!payload.accept, me.shard)
    case 'party_respond':
      return { ...cur, invites: cur.invites.filter((i) => i.id !== payload.id) }
    case 'beacon_create': {
      const beacon: SocialBeacon = {
        id: `bk-${now}`,
        kind: (payload.kind as SocialBeacon['kind']) || 'medical',
        fromCode: me.code,
        fromHandle: me.handle,
        shard: me.shard || 'LOCAL',
        location: place,
        note: String(payload.note || ''),
        coords: null,
        at: now,
        helpers: [],
      }
      return { ...cur, beacons: [beacon, ...cur.beacons].slice(0, 12) }
    }
    case 'beacon_offer':
      return { ...cur, beacons: cur.beacons.map((b) => (b.id === payload.id ? offerHelp(b, me) : b)) }
    case 'danger_report': {
      const danger: SocialDanger = {
        id: `dg-${now}`,
        kind: (payload.kind as SocialDanger['kind']) || 'pirates',
        location: place,
        shard: me.shard || 'LOCAL',
        by: me.handle,
        at: now,
      }
      return { ...cur, dangers: [danger, ...cur.dangers].slice(0, 16) }
    }
    default:
      return cur
  }
}

type Post = <T = unknown>(payload: Record<string, unknown>) => Promise<T | null>

async function callRelay(site: string | undefined, post: Post | undefined, payload: Record<string, unknown>): Promise<SocialSnapshot | null> {
  if (isPreviewMode()) return null
  if (post) return post<SocialSnapshot>(payload)
  return site ? socialCall(site, payload) : null
}

export function useSocial(
  site: string | undefined,
  handle: string | null | undefined,
  shard: string | null | undefined,
  ship: string | null | undefined,
  location: string | null | undefined,
  enabled: boolean,
  post?: Post,
) {
  const [snap, setSnap] = useState<SocialSnapshot>(getSnap)
  const [live, setLive] = useState(false)
  const code = myFriendCode()

  useEffect(() => {
    listeners.add(setSnap)
    setSnap(getSnap())
    return () => {
      listeners.delete(setSnap)
    }
  }, [])

  useEffect(() => {
    if (!enabled || (!site && !post) || isPreviewMode()) return
    let gone = false
    const sync = async () => {
      if (typeof document !== 'undefined' && document.hidden) return
      const payload = {
        action: 'heartbeat',
        code,
        handle: handle || 'Pilot',
        shard: shard ?? '',
        ship: ship ?? '',
        location: location ?? '',
      }
      const next = await callRelay(site, post, payload)
      if (!gone && next) {
        setSharedSnap(next)
        setLive(true)
      }
    }
    void sync()
    const id = setInterval(() => void sync(), 8000)
    return () => {
      gone = true
      clearInterval(id)
    }
  }, [site, post, code, handle, shard, ship, location, enabled])

  const act = async (payload: Record<string, unknown>) => {
    const next = await callRelay(site, post, { ...payload, code, handle: handle || 'Pilot', shard: shard ?? '' })
    if (next) {
      setSharedSnap(next)
      setLive(true)
      return
    }
    // Without the relay, the change is applied locally.
    setSharedSnap((cur) => applyLocally(cur, payload, { code, handle: handle || 'Pilot', shard: shard ?? null, location: location ?? null }))
  }

  return { snap, live, code, act }
}
