import { readStored, writeStored } from './storage'

export interface SocialFriend {
  code: string
  handle: string
  online: boolean
  ship: string | null
  location: string | null
  shard: string | null
  inParty: boolean
}

export interface SocialFriendRequest {
  id: string
  fromCode: string
  fromHandle: string
  at: number
}

export interface SocialPartyInvite {
  id: string
  fromCode: string
  fromHandle: string
  partyId: string
  at: number
}

export interface SocialPartyMember {
  code: string
  handle: string
  ship: string | null
  location: string | null
  you: boolean
}

export interface SocialBeacon {
  id: string
  kind: 'medical' | 'combat' | 'mining' | 'fuel'
  fromCode: string
  fromHandle: string
  shard: string
  location: string
  note: string
  coords: [number, number, number] | null
  at: number
  helpers: { code: string; handle: string; accepted: boolean }[]
}

export interface SocialDanger {
  id: string
  kind: 'interdiction' | 'pirates' | 'pvp' | 'camp'
  location: string
  shard: string
  by: string
  at: number
}

export interface SocialSnapshot {
  code: string
  friends: SocialFriend[]
  requests: SocialFriendRequest[]
  invites: SocialPartyInvite[]
  party: SocialPartyMember[]
  beacons: SocialBeacon[]
  dangers: SocialDanger[]
}

const CODE_KEY = 'cit.social.code'
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function myFriendCode(): string {
  if (typeof localStorage === 'undefined') return 'CIT-DEMO-0001'
  const existing = readStored(CODE_KEY)
  if (existing && /^CIT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing)) return existing
  const seg = () => Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('')
  const next = `CIT-${seg()}-${seg()}`
  writeStored(CODE_KEY, next)
  return next
}

export function demoSocial(now = Date.now()): SocialSnapshot {
  return {
    code: myFriendCode(),
    friends: [
      {
        code: 'CIT-NOVA-7742',
        handle: 'Nova_Reyes',
        online: true,
        ship: 'RSI Constellation Andromeda',
        location: 'Orison',
        shard: 'pub_euw1b_90421_140',
        inParty: true,
      },
      {
        code: 'CIT-KEST-8810',
        handle: 'Kestrel-77',
        online: true,
        ship: 'Drake Cutlass Black',
        location: 'Yela',
        shard: 'pub_euw1b_90421_140',
        inParty: false,
      },
      { code: 'CIT-VALK-2291', handle: 'Valkyrie_FR', online: false, ship: null, location: null, shard: null, inParty: false },
    ],
    requests: [{ id: 'demo-fr-1', fromCode: 'CIT-ORIO-5519', fromHandle: 'Orion_K', at: now - 30_000 }],
    invites: [],
    party: [
      { code: myFriendCode(), handle: 'Citadelle_Pilot', ship: 'Aegis Gladius', location: 'Port Tressler', you: true },
      { code: 'CIT-NOVA-7742', handle: 'Nova_Reyes', ship: 'RSI Constellation Andromeda', location: 'Orison', you: false },
    ],
    beacons: [
      {
        id: 'demo-bk-1',
        kind: 'medical',
        fromCode: 'CIT-MEDC-4012',
        fromHandle: 'Soren_V',
        shard: 'pub_euw1b_90421_140',
        location: 'Daymar · Shubin SCD-1',
        note: 'Down in the bunker, 2 enemies left',
        coords: null,
        at: now - 140_000,
        helpers: [],
      },
    ],
    dangers: [
      { id: 'demo-dg-1', kind: 'interdiction', location: 'OM-1 Crusader → Hurston', shard: 'pub_euw1b_90421_140', by: 'Kestrel-77', at: now - 240_000 },
    ],
  }
}

export async function socialCall(site: string, payload: Record<string, unknown>): Promise<SocialSnapshot | null> {
  // The browser preview has no local API to call.
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    /^https?:\/\//i.test(site) &&
    !site.includes('localhost') &&
    !site.includes('127.0.0.1')
  ) {
    return null
  }
  try {
    const res = await fetch(`${site.replace(/\/$/, '')}/api/social`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-citadelle-app': '1' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) return null
    return (await res.json()) as SocialSnapshot
  } catch {
    return null
  }
}
