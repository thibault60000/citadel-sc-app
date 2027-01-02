// Data built by the website. The `briefs` and `texts` fields only serve app versions before 1.0.

export type Kind = 'fps' | 'ship' | 'both' | 'mining' | 'salvage' | 'cargo' | 'other'

export interface BriefLabels {
  reward: string
  difficulty: string
  enemies: string
  blueprints: string
  illegal: string
  shareable: string
  range: string
  // Label of each blank in the game's text, such as Location.
  vars: Record<string, string>
  other: string
  // "Terrain: Bunker · on foot".
  terrain: string
  onFoot: string
  inShip: string
  space: string
  reputation: string
  system: string
  lore: string
  kinds: Record<QuickKind, string>
  grounds: Record<QuickGround, string>
}

export type QuickKind = 'cargo' | 'salvage' | 'mining' | 'combat' | 'search' | 'recovery' | 'contract'
export type QuickGround = 'bunker' | 'cave' | 'outpost' | 'station' | 'derelict' | 'asteroid'

export interface TagParts {
  // "FPS", "Ship", "FPS + ship" or the activity.
  mode?: string | null
  place?: string | null
  reward?: string | null
  rep?: string | null
  bp?: boolean
}

// 12,500 becomes 12.5k, with the language's decimal mark.
function shortMoney(n: number, decimal = ','): string {
  const f = (x: number) => (Math.round(x * 10) / 10).toString().replace('.', decimal)
  if (n >= 1e6) return `${f(n / 1e6)}M`
  if (n >= 1e3) return `${f(n / 1e3)}k`
  return String(Math.round(n))
}

export function rewardText(min: number | null, max: number | null, decimal = ','): string | null {
  const lo = min ?? max
  const hi = max ?? min
  if (!lo || !hi) return null
  return lo === hi ? shortMoney(lo, decimal) : `${shortMoney(lo, decimal)}–${shortMoney(hi, decimal)}`
}

export interface DesktopMission {
  id: string
  // Key of the title in global.ini, in lower case.
  key: string
  title: string
  // English title, with blanks as [LOCATION].
  en: string
  type: string
  tags: TagParts
  kind: Kind
  reward: [number | null, number | null]
  rep: number | null
  // Contracts can share a title. `rep` is the lowest reputation among them, this is the highest.
  repMax?: number | null
  blueprints: string[]
  systems: string[]
  difficulty: [number, number] | null
  enemies: { min: number; max: number; ships: string[]; faction?: string | null } | null
  illegal: boolean
  shareable: boolean
  minutes: number | null
  // Keys of the briefing texts in global.ini, in lower case.
  texts: string[]
}

export interface DesktopBlueprint {
  slug: string
  name: string
  // Translated name, when it differs.
  shown: string
  aliases: string[]
  // Missing from older bundles.
  kind?: string
  image?: string | null
}

export interface QuickFact {
  label: string
  value: string
}

export interface QuickSheet {
  title: string
  sub: string
  image: string | null
  facts: QuickFact[]
  where: { label: string; items: string[] } | null
  text: string | null
  href: string
}

export interface DesktopBundle {
  version: string
  lang: string
  missions: DesktopMission[]
  // Missing from older bundles.
  briefs?: DesktopMission[]
  blueprints: DesktopBlueprint[]
  labels: BriefLabels
  // Missing from older bundles.
  ships?: DesktopShip[]
  // Keyed by lower-case class name. Missing from bundles before 1.4.
  gear?: Record<string, string>
  // Missing from older bundles.
  places?: DesktopPlace[]
}

export const PLACE_SERVICES = ['hab', 'clinic', 'refuel', 'repair', 'refinery', 'shops', 'food', 'trade', 'freight', 'cargo'] as const
export type PlaceService = (typeof PLACE_SERVICES)[number]
export type DesktopPlaceKind = 'system' | 'star' | 'planet' | 'moon' | 'belt' | 'site' | 'city' | 'station' | 'outpost'

export interface DesktopPlace {
  slug: string
  name: string
  system: string | null
  // Used by the arrival title. Missing from older bundles.
  kind?: DesktopPlaceKind
  // The world it stands on or orbits.
  parent?: string | null
  // Other names the game may use.
  aliases?: string[]
  // 1 for each service of a place. For a world, how many of its places have it.
  services?: Partial<Record<PlaceService, number>>
  // For a world, how many places it has.
  places?: number
  armistice?: boolean
  // Who the contracts of the place send against the player. Missing from bundles before 1.6, like the ores.
  hostiles?: { faction: string | null; ships: string[]; contracts: number }[]
  ores?: string[]
}

export interface DesktopShip {
  // As written in Game.log, such as RSI_Galaxy.
  cls: string
  slug: string
  name: string
  image: string | null
  role: string | null
  size: number | null
  cargo: number | null
  // Top speeds in m/s. Missing from bundles before 0.7.
  scm?: number | null
  nav?: number | null
  // Hologram model. Missing from bundles before 1.0.
  holo?: string | null
}
