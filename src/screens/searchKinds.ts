import type { IconName, Tone } from '../ui'

// Kinds returned by the site's search.
const KINDS: Partial<Record<string, { label: string; icon: IconName; tone: Tone }>> = {
  ship: { label: 'Ship', icon: 'i-ship', tone: 'blue' },
  part: { label: 'Component', icon: 'i-chip', tone: 'blue' },
  set: { label: 'Set', icon: 'i-helmet', tone: 'violet' },
  armor: { label: 'Armour', icon: 'i-helmet', tone: 'violet' },
  weapon: { label: 'Weapon', icon: 'i-target', tone: 'violet' },
  mining: { label: 'Mining', icon: 'i-pick', tone: 'violet' },
  blueprint: { label: 'Blueprint', icon: 'i-wrench', tone: 'violet' },
  material: { label: 'Material', icon: 'i-gem', tone: 'amber' },
  ore: { label: 'Ore', icon: 'i-gem', tone: 'amber' },
  commodity: { label: 'Commodity', icon: 'i-coins', tone: 'amber' },
  place: { label: 'Place', icon: 'i-pin', tone: 'green' },
  body: { label: 'Celestial body', icon: 'i-orbit', tone: 'green' },
  zone: { label: 'Contested zone', icon: 'i-shield', tone: 'green' },
  mission: { label: 'Contract', icon: 'i-news', tone: 'green' },
  wikelo: { label: 'Wikelo', icon: 'i-star', tone: 'green' },
  item: { label: 'Item', icon: 'i-box', tone: 'green' },
}

export const toneOf = (kind: string): Tone => KINDS[kind]?.tone ?? 'ink'
export const iconOf = (kind: string): IconName => KINDS[kind]?.icon ?? 'i-hex'
export const labelOf = (kind: string): string => KINDS[kind]?.label ?? kind
