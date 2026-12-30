export type HelmetWhere = 'on' | 'hook' | 'hand' | 'off'

export interface Worn {
  port: string
  cls: string
  home?: string | null
  parts?: string[]
}

export const ARMOR_SLOTS = ['helmet', 'torso', 'arms', 'legs'] as const
export type ArmorSlot = (typeof ARMOR_SLOTS)[number]
export type Weight = 'light' | 'medium' | 'heavy'

export interface WeaponSlot {
  slot: string
  cls: string
  held: boolean
  parts: string[]
}

export interface Loadout {
  hand: string | null
  carried: string[]
  slots: WeaponSlot[]
  armor: Record<ArmorSlot, { cls: string; weight: Weight | null } | null>
  undersuit: string | null
  backpack: { cls: string; weight: Weight | null } | null
  // Spare magazines for the weapon in hand, or all of them.
  mags: number
  medpens: number
  oxypens: number
}

const PORTS: Record<ArmorSlot, string> = { helmet: 'Armor_Helmet', torso: 'Armor_Torso', arms: 'Armor_Arms', legs: 'Armor_Legs' }
// Hands also hold crates and drinks, and the log keeps them once they are gone. Only these count.
const HELD =
  /_(rifle|pistol|smg|lmg|hmg|shotgun|sniper|special|crossbow|glauncher|spewgun|multitool|tool|tractor|salvage|medgun|fire|binoculars|melee|knife|gren)(_|$)/
const MAG = /_mag(_|$)/
const held = (cls: string) => HELD.test(cls.toLowerCase()) && !MAG.test(cls.toLowerCase())

// volt_rifle_energy_01_mag fits volt_rifle_energy_01_black01.
export function fits(mag: string, gun: string): boolean {
  const base = mag.toLowerCase().split(/_mag(?:_|$)/)[0]
  const g = gun.toLowerCase()
  return g === base || g.startsWith(`${base}_`)
}

const weightOf = (cls: string) => (/_(light|medium|heavy)(_|$)/.exec(cls.toLowerCase())?.[1] as Weight | undefined) ?? null

// Reads tags such as `module_attach:grin_multitool_tractor_01`.
export function moduleLabel(parts: string[] | undefined): string | null {
  if (!parts?.length) return null
  const mod = parts.find((p) => p.startsWith('module_attach:'))
  if (!mod) return null
  const cls = mod.slice('module_attach:'.length).toLowerCase()
  if (cls.includes('tractor')) return 'TRACTOR'
  if (cls.includes('mining') || cls.includes('orebit')) return 'MINING'
  if (cls.includes('salvage') || cls.includes('cambio')) return 'SALVAGE'
  if (cls.includes('heal') || cls.includes('life') || cls.includes('med')) return 'MEDICAL'
  if (cls.includes('cutter') || cls.includes('oxy')) return 'CUTTER'
  return cls.replace(/_\d+$/, '').split('_').at(-1)?.toUpperCase() ?? null
}

// Null until the log says something.
export function loadout(gear: Worn[] | undefined): Loadout | null {
  if (!gear?.length) return null
  const at = (port: string) => gear.find((w) => w.port === port)?.cls ?? null
  const handWorn = [gear.find((w) => w.port === 'weapon_attach_hand_right'), gear.find((w) => w.port === 'weapon_attach_hand_left')].find(
    (w) => w && held(w.cls),
  )
  const hand = handWorn?.cls ?? null
  // A pen or a magazine in hand is about to be used.
  const stowed = gear.filter((w) => !w.port.startsWith('weapon_attach_hand_'))
  const count = (re: RegExp) => stowed.filter((w) => re.test(w.cls.toLowerCase())).length
  const mags = stowed.filter((w) => MAG.test(w.cls.toLowerCase()))
  const piece = (slot: ArmorSlot) => {
    const cls = at(PORTS[slot])
    return cls ? { cls, weight: weightOf(cls) } : null
  }
  const bpCls = at('backpack') ?? gear.find((w) => w.port.toLowerCase().includes('backpack'))?.cls ?? null
  const slots: WeaponSlot[] = []
  for (const w of gear) {
    const isHand = w.port.startsWith('weapon_attach_hand_')
    if (!held(w.cls)) continue
    if (isHand) {
      slots.push({ slot: w.home ?? w.port, cls: w.cls, held: true, parts: w.parts ?? [] })
    } else if (w.port.startsWith('wep_') || w.port.startsWith('utility_attach_')) {
      slots.push({ slot: w.port, cls: w.cls, held: false, parts: w.parts ?? [] })
    }
  }
  return {
    hand,
    carried: stowed.filter((w) => (w.port.startsWith('wep_') || w.port.startsWith('utility_attach_')) && held(w.cls)).map((w) => w.cls),
    slots,
    armor: { helmet: piece('helmet'), torso: piece('torso'), arms: piece('arms'), legs: piece('legs') },
    undersuit: at('Armor_Undersuit'),
    backpack: bpCls ? { cls: bpCls, weight: weightOf(bpCls) } : null,
    mags: hand ? mags.filter((m) => fits(m.cls, hand)).length : mags.length,
    medpens: count(/_consumable_healing_/),
    oxypens: count(/_consumable_oxygen_/),
  }
}

export const DEMO_GEAR: Worn[] = [
  { port: 'Armor_Undersuit', cls: 'rsi_odyssey_undersuit_01' },
  { port: 'Armor_Helmet', cls: 'fta_medium_helmet_01_05_11' },
  { port: 'Armor_Torso', cls: 'grin_utility_medium_core_02_03_11' },
  { port: 'Armor_Arms', cls: 'grin_utility_medium_arms_02_03_11' },
  { port: 'Armor_Legs', cls: 'grin_utility_medium_legs_02_03_11' },
  { port: 'backpack', cls: 'qrt_combat_medium_backpack_01' },
  { port: 'weapon_attach_hand_right', cls: 'volt_rifle_energy_01', home: 'wep_stocked_1' },
  { port: 'wep_stocked_2', cls: 'klwe_sniper_energy_01' },
  { port: 'wep_sidearm', cls: 'klwe_pistol_energy_01' },
  { port: 'utility_attach_1', cls: 'grin_multitool_01', parts: ['module_attach:grin_multitool_tractor_01'] },
  { port: 'magazine_attach_1', cls: 'volt_rifle_energy_01_mag' },
  { port: 'magazine_attach_2', cls: 'volt_rifle_energy_01_mag' },
  { port: 'magazine_attach_3', cls: 'volt_rifle_energy_01_mag' },
  { port: 'medPen_attach_1', cls: 'crlf_consumable_healing_01' },
  { port: 'medPen_attach_2', cls: 'crlf_consumable_healing_01' },
  { port: 'oxyPen_attach_1', cls: 'crlf_consumable_oxygen_01' },
]
export const DEMO_NAMES: Record<string, string> = {
  volt_rifle_energy_01: 'Parallax Energy Assault Rifle',
  klwe_sniper_energy_01: 'Arrowhead Sniper Rifle',
  klwe_pistol_energy_01: 'Arclight Pistol',
  grin_multitool_01: 'Pyro RYT Multi-Tool',
  qrt_combat_medium_backpack_01: 'CSP-68H Backpack',
}
