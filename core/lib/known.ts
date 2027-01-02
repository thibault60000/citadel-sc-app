// What the site's data says about a contract or a place. The game itself reports neither enemies nor rewards.
import type { DesktopMission, DesktopPlace } from './pack'

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}[\]]+/gu, ' ')
    .trim()

// Text packs add their own labels to titles: <EM4>[Ship]</EM4>.
const bare = (title: string) => plain(title.replace(/<(EM\d)>.*?<\/\1>/gi, ' ').replace(/\[[^\]]*\]/g, ' ')) || plain(title)
// Shorter than this, the start of a title says too little.
const MIN_START = 12

// How many letters of a title match, its blanks such as [LOCATION] standing for anything.
function match(pattern: string, title: string): number {
  const parts = plain(pattern)
    .split(/\[[^\]]*\]/)
    .map((x) => x.trim())
  if (parts.length === 1 && parts[0] === title) return title.length + 1
  const fixed = parts.join('').length
  if (fixed < 5) return 0
  let at = 0
  for (const [i, part] of parts.entries()) {
    if (!part) continue
    const found = title.indexOf(part, at)
    if (found < 0 || (i === 0 && found > 0)) return 0
    at = found + part.length
  }
  const whole = !parts[parts.length - 1] || at === title.length
  return whole ? fixed + 1 : fixed >= MIN_START && title[at] === ' ' ? fixed : 0
}

export function missionOf(missions: DesktopMission[] | undefined, title: string | null | undefined): DesktopMission | null {
  if (!missions || !title) return null
  const wanted = bare(title)
  let best: DesktopMission | null = null
  let score = 0
  for (const m of missions) {
    const n = Math.max(match(m.title, wanted), match(m.en, wanted))
    if (n > score) [best, score] = [m, n]
  }
  return best
}

interface Named {
  name: string
  shown: string
  aliases: string[]
}

// Each blueprint of a contract, and whether the player has it. Every one is as likely as the others.
export function dropsOf(m: DesktopMission, blueprints: Named[] | undefined, owned: string[]): { name: string; shown: string; has: boolean }[] {
  const mine = new Set(owned.map(plain))
  const byName = new Map(blueprints?.map((b) => [b.name, b]))
  return m.blueprints.map((name) => {
    const b = byName.get(name)
    const has = [name, ...(b ? [b.shown, ...b.aliases] : [])].some((x) => mine.has(plain(x)))
    return { name, shown: b?.shown ?? name, has }
  })
}

export interface Hostiles {
  faction: string | null
  ships: string[]
  // Contracts that put them there.
  contracts: number
}

export interface Around {
  place: DesktopPlace | null
  system: string | null
  hostiles: Hostiles[]
  // Whether they are those of the place itself rather than of the whole system.
  exact: boolean
  ores: string[]
}

const MAX_SHIPS = 6

export function aroundOf(path: string[], places: DesktopPlace[] | undefined, missions: DesktopMission[] | undefined): Around {
  const byName = new Map<string, DesktopPlace>()
  for (const p of places ?? []) for (const n of [p.name, ...(p.aliases ?? [])]) if (!byName.has(plain(n))) byName.set(plain(n), p)
  const names = [...path].reverse().map((n) => plain(n).replace(/ (solar )?system$/, ''))
  const found = names.flatMap((n) => byName.get(n) ?? [])
  const place = found[0] ?? null
  const systems = new Set([...(places ?? []).map((p) => p.system), ...(missions ?? []).flatMap((m) => m.systems)])
  const system = place?.system ?? [...systems].find((s) => s && names.includes(plain(s))) ?? null
  const own = found.find((p) => p.hostiles?.length)?.hostiles
  const ores = found.find((p) => p.ores?.length)?.ores ?? []
  if (own) return { place, system, hostiles: own, exact: true, ores }
  const groups = new Map<string | null, Hostiles>()
  for (const m of missions ?? []) {
    if (!m.enemies || !system || !m.systems.includes(system)) continue
    const faction = m.enemies.faction ?? null
    const g = groups.get(faction) ?? { faction, ships: [], contracts: 0 }
    g.contracts++
    for (const s of m.enemies.ships) if (g.ships.length < MAX_SHIPS && !g.ships.includes(s)) g.ships.push(s)
    groups.set(faction, g)
  }
  return { place, system, hostiles: [...groups.values()].sort((a, b) => b.contracts - a.contracts), exact: false, ores }
}
