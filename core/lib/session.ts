// The play session, kept by the app on the player's PC (src-tauri/src/session.rs).

export interface SessionEntry {
  at: number
  // money, contract, failed, withdrawn, kill, lost, death, blueprint, buy or sell.
  kind: string
  text: string
  amount?: number
}

export interface Session {
  started: number
  ended: number
  channel: string
  startBalance: number | null
  balance: number | null
  earned: number
  spent: number
  contracts: number
  failed: number
  kills: number
  lost: number
  deaths: number
  jumps: number
  blueprints: number
  // Balance over time. Only for the current session, like the entries.
  points?: [number, number][]
  // Latest first.
  entries?: SessionEntry[]
}

export interface SessionState {
  current: Session | null
  // Latest first.
  past: Session[]
  owned: string[]
}

export type SessionEdit = { do: 'own'; name: string; on: boolean } | { do: 'forget' }

export const netOf = (s: Session) => s.earned - s.spent
export const secondsOf = (s: Session, now?: number) => Math.max(0, ((now ?? s.ended) - s.started) / 1000)

// Between two saves, a session still going has an end up to half a minute old.
const ALIVE_MS = 90_000
export const isLive = (s: Session, now: number) => now - s.ended < ALIVE_MS

// Meaningless over a few minutes.
const MIN_RATE_S = 300
export const perHour = (amount: number, seconds: number) => (seconds < MIN_RATE_S ? null : (amount * 3600) / seconds)

export interface Totals {
  sessions: number
  seconds: number
  net: number
  contracts: number
  kills: number
  deaths: number
  blueprints: number
}

export function totalsOf(list: Session[]): Totals {
  const t: Totals = { sessions: list.length, seconds: 0, net: 0, contracts: 0, kills: 0, deaths: 0, blueprints: 0 }
  for (const s of list) {
    t.seconds += secondsOf(s)
    t.net += netOf(s)
    t.contracts += s.contracts
    t.kills += s.kills
    t.deaths += s.deaths
    t.blueprints += s.blueprints
  }
  return t
}

// Short sessions (a crash at the loading screen) would only add noise to the chart.
export const worthShowing = (s: Session) => secondsOf(s) >= 120 || netOf(s) !== 0 || s.contracts > 0

export const demoSession = (now: number): SessionState => {
  const min = 60_000
  const started = now - 108 * min
  const entries: SessionEntry[] = [
    { at: now - 4 * min, kind: 'contract', text: 'Sample Hunt · Hard', amount: 48_500 },
    { at: now - 6 * min, kind: 'kill', text: 'DRAK_Cutlass_Black' },
    { at: now - 21 * min, kind: 'buy', text: '32 SCU', amount: -61_200 },
    { at: now - 33 * min, kind: 'blueprint', text: 'Sample Repeater S2' },
    { at: now - 34 * min, kind: 'contract', text: 'Sample Delivery', amount: 72_000 },
    { at: now - 52 * min, kind: 'death', text: '' },
    { at: now - 60 * min, kind: 'money', text: '', amount: -3_150 },
    { at: now - 77 * min, kind: 'sell', text: '64 SCU', amount: 118_400 },
  ]
  const points: [number, number][] = [[started, 1_079_750]]
  for (const e of [...entries].reverse()) if (e.amount) points.push([e.at, points[points.length - 1][1] + e.amount])
  const base = { channel: 'LIVE', startBalance: null, balance: null, failed: 0, lost: 0 }
  const past = [182, -41, 96, 240, 12, -8, 155, 64, 310, 88].map((k, i) => ({
    ...base,
    started: now - (i + 1) * 26 * 60 * min,
    ended: now - (i + 1) * 26 * 60 * min + (50 + ((i * 37) % 90)) * min,
    earned: Math.max(0, k) * 1000 + 20_000,
    spent: Math.max(0, -k) * 1000 + 20_000,
    contracts: (i * 3) % 7,
    kills: (i * 5) % 9,
    deaths: i % 3,
    jumps: 4 + i,
    blueprints: i % 2,
  }))
  return {
    current: {
      ...base,
      started,
      ended: now,
      startBalance: points[0][1],
      balance: points[points.length - 1][1],
      earned: 238_900,
      spent: 64_350,
      contracts: 2,
      kills: 1,
      deaths: 1,
      jumps: 6,
      blueprints: 1,
      points,
      entries,
    },
    past,
    owned: ['Sample Repeater S2'],
  }
}
