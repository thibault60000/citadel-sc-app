// Read from Game.log: the telemetry has nothing on groups, and a single health figure for the whole body.

import { DEMO_GEAR, type HelmetWhere, type Worn } from './gear'

export const BODY_PARTS = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const
export type BodyPart = (typeof BODY_PARTS)[number]

export interface Wound {
  part: BodyPart
  // Medical bed tier, from T1 for the worst to T3.
  tier: number
  at: number
}

export interface HeldContract {
  id: string
  title: string
  objective?: string | null
  objectives?: string[]
  acceptedAt: number
  status?: string | null
}

export interface LogEvent {
  at: number
  kind: string
  text: string
}

export type Stage = 'off' | 'menu' | 'loading' | 'playing'

export interface Party {
  // Missing from older apps.
  stage?: Stage
  playing: boolean
  grouped: boolean
  since: number | null
  // Members close enough for the game to show them.
  near: number
  // Only the game can answer it.
  invite: { from: string; at: number } | null
  invitedBy: string | null
  // Others in the crew channel of the ship.
  crew?: string[]
  // Null until the game says so.
  monitored?: boolean | null
  private?: boolean
  // Owners of the ships the player boarded, latest first.
  seen: { name: string; ship: string; at: number }[]
  // Worst first.
  wounds: Wound[]
  gear: Worn[]
  helmetWhere?: HelmetWhere
  handle?: string | null
  shard?: string | null
  atcAt?: number | null
  navTarget?: string | null
  contracts?: HeldContract[]
  events?: LogEvent[]
}

export const demoParty = (now: number): Party => ({
  stage: 'playing',
  playing: true,
  grouped: true,
  since: now - 42 * 60_000,
  near: 3,
  invite: null,
  invitedBy: 'Nova_Reyes',
  crew: ['Kestrel-77'],
  monitored: true,
  private: false,
  seen: [
    { name: 'Nova_Reyes', ship: 'RSI Constellation Andromeda', at: now - 12 * 60_000 },
    { name: 'Kestrel-77', ship: 'Drake Cutlass Black', at: now - 38 * 60_000 },
  ],
  wounds: [{ part: 'leftArm', tier: 2, at: now - 5 * 60_000 }],
  gear: DEMO_GEAR,
  helmetWhere: 'on',
  handle: 'Citadel_Pilot',
  shard: 'pub_euw1b_90421_140',
  atcAt: now - 6 * 60_000,
  navTarget: 'Stanton2_Orison',
  contracts: [
    {
      id: 'demo-1',
      title: 'VLRT Bounty · Target Elimination',
      objective: 'Neutralize target near Yela',
      objectives: ['Travel to Yela asteroid belt', 'Neutralize target near Yela'],
      acceptedAt: now - 18 * 60_000,
    },
    {
      id: 'demo-2',
      title: 'Covalex Cargo · Priority Hauling',
      objective: 'Deliver 12 SCU to Port Tressler',
      objectives: ['Collect 12 SCU at Seraphim', 'Deliver 12 SCU to Port Tressler'],
      acceptedAt: now - 32 * 60_000,
    },
  ],
  events: [
    { at: now - 2 * 60_000, kind: 'objective', text: 'Neutralize target near Yela' },
    { at: now - 6 * 60_000, kind: 'atc', text: '' },
    { at: now - 12 * 60_000, kind: 'board', text: 'RSI Constellation Andromeda (Nova_Reyes)' },
    { at: now - 18 * 60_000, kind: 'contract', text: 'VLRT Bounty · Target Elimination' },
  ],
})
