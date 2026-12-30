import {
  BODIES,
  DEFAULT_DRIVE,
  KIND_LABELS,
  POIS,
  QT_DRIVES,
  resolveLocation,
  type CustomMarker,
  type PoiKind,
  type QuantumDrive,
  type SysId,
} from '../../../lib/mapdata'
import { readStored, readStoredJson, writeStored } from '../../../lib/storage'
import type { DangerPinItem, RouteSearchHit } from './starmapRouteTab'
import type { MissionPinItem, PartyPinItem } from './starmapSide'
import type { MapFilters } from './starmapStageHud'

const MARKERS_KEY = 'cit.map.markers'
const DRIVE_KEY = 'cit.map.drive'
const SIDE_KEY = 'cit.map.sideOpen'

export const DEFAULT_FILTERS: MapFilters = {
  stations: true,
  outposts: true,
  bunkers: true,
  oms: true,
  grid: true,
  party: true,
  missions: true,
  dangers: true,
}

export const loadMarkers = () => readStoredJson<CustomMarker[]>(MARKERS_KEY, [])
export const saveMarkers = (list: CustomMarker[]) => writeStored(MARKERS_KEY, JSON.stringify(list))

export function loadDrive(): QuantumDrive {
  const name = readStored(DRIVE_KEY)
  return QT_DRIVES.find((d) => d.name === name) ?? DEFAULT_DRIVE
}
export const saveDrive = (name: string) => writeStored(DRIVE_KEY, name)

export function loadSideOpen(fallback: boolean): boolean {
  const saved = readStored(SIDE_KEY)
  if (saved === '0') return false
  if (saved === '1') return true
  return fallback
}
export const saveSideOpen = (open: boolean) => writeStored(SIDE_KEY, open ? '1' : '0')

export function searchNodes(q: string, t: (k: string) => string): RouteSearchHit[] {
  const s = q.trim().toLowerCase()
  if (!s) return []
  const hits: RouteSearchHit[] = []
  for (const b of BODIES) {
    if (b.kind === 'star') continue
    if (b.name.toLowerCase().includes(s) || b.id.includes(s) || b.aliases?.some((a) => a.includes(s))) {
      hits.push({ id: b.id, name: b.name, sub: `${t(b.kind === 'moon' ? 'Moon' : 'Planet')} · ${b.sys.toUpperCase()}`, sys: b.sys })
    }
  }
  for (const p of POIS) {
    if (p.name.toLowerCase().includes(s) || p.id.includes(s) || (p.body?.includes(s) ?? false) || p.aliases?.some((a) => a.includes(s))) {
      hits.push({ id: p.id, name: p.name, sub: `${t(KIND_LABELS[p.kind])} · ${(p.body ?? p.sys).toUpperCase()}`, sys: p.sys })
    }
  }
  return hits.slice(0, 10)
}

export function buildPartyPins(friends: { code: string; handle: string; online: boolean; location?: string | null; ship?: string | null }[]): PartyPinItem[] {
  return friends
    .filter((f) => f.online && f.location)
    .map((f, i) => {
      const loc = resolveLocation([f.location!])
      return {
        id: `party-${f.code}`,
        label: f.handle,
        nodeId: loc.poi?.id ?? loc.body?.id ?? null,
        bodyId: loc.body?.id ?? null,
        lat: loc.poi?.lat ?? i * 22 - 14,
        lon: loc.poi?.lon ?? i * 48 - 30,
        ship: f.ship,
        location: f.location!,
      }
    })
}

export function buildMissionPins(
  tracked: { title: string; objective?: string | null; giver?: string | null } | null | undefined,
  contracts: { id: string; title: string; objective?: string | null }[] | undefined,
  fallbackBodyId: string | null,
): MissionPinItem[] {
  const all = [
    ...(tracked ? [{ id: 'tracked', title: tracked.title, text: `${tracked.title} ${tracked.objective ?? ''} ${tracked.giver ?? ''}` }] : []),
    ...(contracts ?? []).map((x) => ({ id: x.id, title: x.title, text: `${x.title} ${x.objective ?? ''}` })),
  ]
  return all.map((m, idx) => {
    const loc = resolveLocation([m.text])
    const bodyId = loc.body?.id ?? fallbackBodyId ?? 'hurston'
    return {
      id: `mis-${m.id}-${idx}`,
      label: loc.poi?.name ?? loc.body?.name ?? m.title.slice(0, 22),
      title: m.title,
      nodeId: loc.poi?.id ?? bodyId,
      bodyId,
      lat: loc.poi?.lat ?? 18 - idx * 24,
      lon: loc.poi?.lon ?? -10 + idx * 38,
      sys: loc.sys as SysId,
    }
  })
}

export function buildDangerPins(dangers: { id: string; kind: string; location: string; by: string }[], fallbackBodyId: string | null): DangerPinItem[] {
  return dangers.map((d, idx) => {
    const loc = resolveLocation([d.location])
    return {
      id: d.id,
      label: `${d.kind.toUpperCase()} · ${d.location}`,
      bodyId: loc.body?.id ?? fallbackBodyId ?? 'crusader',
      lat: loc.poi?.lat ?? -16 + idx * 18,
      lon: loc.poi?.lon ?? 28 - idx * 30,
      by: d.by,
      kind: d.kind,
      location: d.location,
    }
  })
}

const KIND_ORDER: PoiKind[] = ['city', 'station', 'commarray', 'dc', 'outpost']
const kindRank = (kind: PoiKind) => (KIND_ORDER.includes(kind) ? KIND_ORDER.indexOf(kind) : KIND_ORDER.length)

export function filterVisiblePois(query: string, focusBodyId: string | null, sys: SysId) {
  const q = query.trim().toLowerCase()
  return POIS.filter((p) => {
    if (q) return p.name.toLowerCase().includes(q) || (p.desc?.toLowerCase().includes(q) ?? false) || (p.body?.includes(q) ?? false)
    return focusBodyId ? p.body === focusBodyId : p.sys === sys
  }).sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.name.localeCompare(b.name))
}
