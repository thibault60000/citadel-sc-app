export interface PilotGearInput {
  helmet: 'on' | 'hook' | 'hand' | 'off'
  armor: {
    undersuit: string | null
    helmet: string | null
    torso: string | null
    arms: string | null
    legs: string | null
    backpack: string | null
  }
  weapons: { slot: string; cls: string; held: boolean }[]
}

export type SlotKey = 'undersuit' | 'torso' | 'arms' | 'legs' | 'helmet' | 'backpack'
export const SLOTS: SlotKey[] = ['undersuit', 'torso', 'arms', 'legs', 'helmet', 'backpack']

export interface PilotIndex {
  version: number
  defaults: Partial<Record<SlotKey, string | null>>
  slots: Partial<Record<SlotKey, string[]>>
  items: Record<string, string>
  guns: Record<string, string>
  gunFiles: string[]
}

let indexPromise: Promise<PilotIndex | null> | null = null
export function loadPilotIndex(): Promise<PilotIndex | null> {
  indexPromise ??= fetch('/pilot/index.json')
    .then(async (r) => {
      if (!r.ok) return null
      const ct = r.headers.get('content-type') ?? ''
      if (ct.includes('text/html')) return null
      return (await r.json()) as PilotIndex
    })
    .catch(() => null)
  return indexPromise
}

export function resolveItem(index: PilotIndex, slot: SlotKey, cls: string | null): string | null {
  if (cls) {
    const low = cls.toLowerCase()
    if (index.items[low]) return index.items[low]
    // Colour variants end in digits, such as _01_01_02.
    const stripped = low.replace(/_\d{2}(?:_\d{2})*$/, '')
    const pool = index.slots[slot] ?? []
    const hit = pool.find((k) => k.replace(/^m_/, '').includes(stripped) || stripped.includes(k.replace(/^m_/, '')))
    if (hit) return hit
    for (const wt of ['heavy', 'medium', 'light']) {
      if (low.includes(wt)) {
        const wHit = pool.find((k) => k.includes(wt))
        if (wHit) return wHit
      }
    }
  }
  return index.defaults[slot] ?? index.slots[slot]?.[0] ?? null
}

export function resolveGun(index: PilotIndex, cls: string): string | null {
  const low = cls.toLowerCase()
  if (index.guns[low]) return index.guns[low]
  for (const [k, v] of Object.entries(index.guns)) {
    if (low.startsWith(k) || k.startsWith(low)) return v
  }
  const parts = low.split(/[^a-z0-9]+/).filter((w) => w.length >= 3)
  for (const g of index.gunFiles ?? []) {
    if (parts.some((p) => g.includes(p))) return g
  }
  return null
}
