import type { HelmetWhere, Worn } from '../../../lib/gear'

export interface PilotGearInput {
  helmet: HelmetWhere
  worn: Worn[]
}

export type PieceKind =
  'undersuit' | 'torso' | 'arms' | 'legs' | 'helmet' | 'backpack' | 'hair' | 'hat' | 'shirt' | 'jacket' | 'pants' | 'shoes' | 'gloves' | 'gun' | 'part'

// Position, then rotation as a quaternion, in metres with the feet at the origin.
export type Placement = [number, number, number, number, number, number, number]
// A socket also names the point of the attached item that goes there.
export type Socket = [...Placement, string?]

export interface PilotModel {
  d: 'items' | 'guns'
  t: PieceKind
  s?: Record<string, Socket>
  o?: Record<string, Placement>
}

export interface PilotIndex {
  version: number
  defaults: Record<string, string>
  models: Record<string, PilotModel>
  items: Record<string, string>
}

const VERSION = 2

let indexPromise: Promise<PilotIndex | null> | null = null
export function loadPilotIndex(): Promise<PilotIndex | null> {
  indexPromise ??= fetch('/pilot/index.json')
    .then(async (r) => {
      if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return null
      const index = (await r.json()) as PilotIndex
      return index.version === VERSION ? index : null
    })
    .catch(() => null)
  return indexPromise
}

// Items newer than the index borrow the model of another colour of the same item. Anything else has no model:
// showing another maker's piece would be wrong.
export function resolveModel(index: PilotIndex, cls: string): string | null {
  const low = cls.toLowerCase()
  if (index.items[low]) return index.items[low]
  const base = /^.*?_\d{2}(?=_|$)/.exec(low)?.[0]
  if (!base) return null
  if (index.items[base]) return index.items[base]
  const sibling = Object.keys(index.items).find((k) => k.startsWith(`${base}_`) && !/_mag(_|$)/.test(k))
  return sibling ? index.items[sibling] : null
}

export interface Fitted {
  model: string
  kind: PieceKind
  // Null when the model already sits at its place on the body.
  at: { socket: Socket; offset: Placement | null }[] | null
}

// Where a drawn weapon sits: the game's own right and left weapon bones.
export const HANDS: Record<string, Socket> = {
  weapon_attach_hand_right: [-0.3907, 0.9904, 0.2918, 0.3465, -0.0171, -0.3068, 0.8862],
  weapon_attach_hand_left: [0.3907, 0.9904, 0.2918, 0.3465, 0.0171, 0.3068, 0.8862],
}

const CARRIERS: PieceKind[] = ['backpack', 'torso', 'legs', 'undersuit']
const isCarried = (kind: PieceKind) => kind === 'gun' || kind === 'part'

export function fitGear(index: PilotIndex, gear: PilotGearInput): Fitted[] {
  const pieces = gear.worn.flatMap((w) => {
    const model = resolveModel(index, w.cls)
    return model ? [{ w, model, kind: index.models[model].t }] : []
  })
  const onBody = new Map(pieces.filter((p) => !isCarried(p.kind) && (p.kind === 'helmet' || !HANDS[p.w.port])).map((p) => [p.kind, p.model]))
  const mount = (socket: Socket, model: string) => ({ socket, offset: (socket[7] && index.models[model].o?.[socket[7]]) || null })

  const mountOf = (port: string, model: string, among = CARRIERS): Fitted['at'] => {
    for (const kind of among) {
      const carrier = onBody.get(kind)
      const socket = carrier && index.models[carrier].s?.[port]
      if (!socket) continue
      const own = mount(socket, model)
      if (kind !== 'backpack') return [own]
      const back = mountOf('backpack', carrier, ['torso', 'undersuit'])
      if (back) return [...back, own]
    }
    return null
  }

  const out: Fitted[] = []
  for (const { w, model, kind } of pieces) {
    if (!isCarried(kind)) {
      if (onBody.get(kind) !== model) continue
      if (kind === 'hair' && (onBody.has('hat') || (onBody.has('helmet') && gear.helmet === 'on'))) continue
      if (kind === 'backpack') {
        const at = mountOf('backpack', model, ['torso', 'undersuit'])
        if (at) out.push({ model, kind, at })
      } else {
        out.push({ model, kind, at: null })
      }
      continue
    }
    const hand = HANDS[w.port]
    const at = hand ? [mount(hand, model)] : mountOf(w.port, model)
    if (!at) continue
    out.push({ model, kind, at })
    for (const part of w.parts ?? []) {
      const [port, cls] = part.split(':')
      const socket = index.models[model].s?.[port]
      const partModel = socket && cls ? resolveModel(index, cls) : null
      if (socket && partModel) out.push({ model: partModel, kind: 'part', at: [...at, mount(socket, partModel)] })
    }
  }
  return out
}

// What stands in while the gear is unknown.
export const defaultFit = (index: PilotIndex): Fitted[] => {
  const d = index.defaults
  const torso = index.models[d.torso]?.s?.backpack
  return Object.entries(d).flatMap(([kind, model]): Fitted[] => {
    if (!index.models[model]) return []
    if (kind !== 'backpack') return [{ model, kind: kind as PieceKind, at: null }]
    return torso ? [{ model, kind, at: [{ socket: torso, offset: (torso[7] && index.models[model].o?.[torso[7]]) || null }] }] : []
  })
}

// Where a helmet hangs on the hip, if the suit says so.
export function hookOf(index: PilotIndex, fit: Fitted[]): Socket | null {
  for (const kind of ['legs', 'undersuit']) {
    const model = fit.find((f) => f.kind === kind)?.model
    const socket = model && index.models[model].s?.helmethook_attach
    if (socket) return socket
  }
  return null
}
