import type { Group, PerspectiveCamera, Vector3 } from 'three'
import { BODIES, findBody, latLonToVec3, OM_POINTS, POIS, resolveNode, type CelestialBody, type MapPoi } from '../../../lib/mapdata'
import type { Three } from '../holo/engine'
import type { MapMarkerPin, StarMapSceneInput } from './starmap3d'
import { SYSTEM_SCALE } from './starmapSceneParts'

export interface MoonTracker {
  body: CelestialBody
  group: Group
  angle: number
  speed: number
  r: number
}

export interface DropAnchor {
  id: string
  label: string
  sub: string
  pos: Vector3
}

const PRIORITY: Partial<Record<MapPoi['kind'], number>> = { station: 11, city: 10, commarray: 7, dc: 6 }

function hiddenBy(kind: MapPoi['kind'], filters: StarMapSceneInput['filters']): boolean {
  switch (kind) {
    case 'station':
    case 'commarray':
      return !filters.stations
    case 'outpost':
    case 'dc':
    case 'scrapyard':
    case 'cave':
    case 'wreck':
      return !filters.outposts
    case 'bunker':
      return !filters.bunkers
    default:
      return false
  }
}

export function createPinProjector(THREE: Three, camera: PerspectiveCamera) {
  const vTmp = new THREE.Vector3()
  const camDir = new THREE.Vector3()
  const normTmp = new THREE.Vector3()
  const pinTmp = new THREE.Vector3()

  const project = (p: Vector3, w: number, h: number, globeCull = false) => {
    vTmp.copy(p).project(camera)
    if (vTmp.z > 1 || vTmp.z < -1) return { x: 0, y: 0, visible: false, dim: false }
    let dim = false
    if (globeCull) {
      camDir.copy(camera.position).normalize()
      const dot = normTmp.copy(p).normalize().dot(camDir)
      if (dot < -0.12) return { x: 0, y: 0, visible: false, dim: true }
      dim = dot < 0.14
    }
    return { x: (vTmp.x * 0.5 + 0.5) * w, y: (-vTmp.y * 0.5 + 0.5) * h, visible: true, dim }
  }

  const bodyPins = (inp: StarMapSceneInput, body: CelestialBody, w: number, h: number, moons: MoonTracker[]): MapMarkerPin[] => {
    const pins: MapMarkerPin[] = []
    if (inp.filters.oms) {
      for (const om of OM_POINTS) {
        const [x, y, z] = latLonToVec3(om.lat, om.lon, 1.48)
        const pr = project(pinTmp.set(x, y, z), w, h, false)
        if (pr.visible) pins.push({ id: om.id, label: om.label, kind: 'om', ...pr, priority: 2 })
      }
    }
    for (const m of moons) {
      const pr = project(m.group.position, w, h, false)
      if (pr.visible) pins.push({ id: `moon-${m.body.id}`, label: m.body.name, kind: 'moon', targetBodyId: m.body.id, ...pr, priority: 8 })
    }
    // The player's marker carries the name of the place, so the place needs no pin of its own.
    const herePoi = inp.hereLatLon ? null : POIS.find((p) => p.id === inp.herePoiId && p.body === body.id && p.lat !== undefined)
    for (const poi of POIS) {
      if (poi.body !== body.id) continue
      if (hiddenBy(poi.kind, inp.filters) || poi === herePoi) continue
      const [x, y, z] = latLonToVec3(poi.lat ?? 0, poi.lon ?? 0, 1.04 + (poi.orbitAlt ?? 0))
      const pr = project(pinTmp.set(x, y, z), w, h, !poi.orbitAlt)
      if (!pr.visible) continue
      const isOrb = Boolean(poi.orbitAlt && (poi.kind === 'station' || poi.kind === 'commarray' || poi.kind === 'wreck'))
      pins.push({
        id: poi.id,
        label: poi.name,
        sub: isOrb ? '3D' : undefined,
        kind: poi.kind,
        poiId: poi.id,
        stationPoiId: isOrb ? poi.id : undefined,
        ...pr,
        priority: PRIORITY[poi.kind] ?? 4,
      })
    }
    if (inp.hereBodyId === body.id) {
      // With only the body known, the marker goes above its pole rather than on a made-up spot.
      const lat = inp.hereLatLon?.lat ?? herePoi?.lat ?? 90
      const lon = inp.hereLatLon?.lon ?? herePoi?.lon ?? 0
      const known = !!(inp.hereLatLon || herePoi)
      const [x, y, z] = latLonToVec3(lat, lon, known ? 1.04 + (herePoi?.orbitAlt ?? 0) : 1.2)
      const pr = project(pinTmp.set(x, y, z), w, h, known && !herePoi?.orbitAlt)
      if (pr.visible) {
        const label = inp.hereLatLon ? `YOU (${lat.toFixed(1)}°, ${lon.toFixed(1)}°)` : `YOU · ${(herePoi?.name ?? body.name).toUpperCase()}`
        pins.push({ id: 'you-pin', label, kind: 'you', ...pr, dim: false, priority: 20 })
      }
    }
    const addSpecial = (list: { id: string; label: string; bodyId: string | null; lat: number; lon: number }[], kind: MapMarkerPin['kind'], prio: number) => {
      for (const item of list) {
        if (item.bodyId !== body.id) continue
        const [x, y, z] = latLonToVec3(item.lat, item.lon, 1.05)
        const pr = project(pinTmp.set(x, y, z), w, h, true)
        if (pr.visible) pins.push({ id: item.id, label: item.label, kind, ...pr, priority: prio })
      }
    }
    if (inp.filters.party) addSpecial(inp.partyPins, 'party', 15)
    if (inp.filters.missions) addSpecial(inp.missionPins, 'mission', 16)
    addSpecial(
      inp.customMarkers.filter((m) => m.body === body.id).map((m) => ({ id: m.id, label: m.name, bodyId: m.body, lat: m.lat, lon: m.lon })),
      'custom',
      14,
    )
    if (inp.filters.dangers) addSpecial(inp.dangerPins, 'danger', 18)
    return pins
  }

  const systemPins = (inp: StarMapSceneInput, w: number, h: number, drops: DropAnchor[]): MapMarkerPin[] => {
    const pins: MapMarkerPin[] = []
    const sysBodies = BODIES.filter((b) => b.sys === inp.sys)
    for (const b of sysBodies) {
      if (b.kind === 'moon') continue
      const pr = project(pinTmp.set(b.x * SYSTEM_SCALE, b.kind === 'star' ? 0 : 0.4, b.z * SYSTEM_SCALE), w, h, false)
      if (!pr.visible) continue
      const isHere = inp.hereBodyId === b.id || sysBodies.some((m) => m.parent === b.id && m.id === inp.hereBodyId)
      pins.push({
        id: `body-${b.id}`,
        label: b.name,
        sub: isHere ? 'YOU' : undefined,
        kind: b.kind === 'star' ? 'om' : 'planet',
        targetBodyId: b.kind === 'star' ? undefined : b.id,
        ...pr,
        priority: isHere ? 20 : 12,
      })
    }
    for (const p of POIS) {
      if (p.sys !== inp.sys || p.body !== null) continue
      const at = resolveNode(p.id)!
      if (p.kind === 'station' && !inp.filters.stations) continue
      const pr = project(pinTmp.set(at.vx * SYSTEM_SCALE, 0.55, at.vz * SYSTEM_SCALE), w, h, false)
      if (!pr.visible) continue
      const isSt = p.kind === 'station' || p.kind === 'gate'
      pins.push({ id: p.id, label: p.name, kind: p.kind, poiId: p.id, stationPoiId: isSt ? p.id : undefined, ...pr, priority: p.kind === 'gate' ? 9 : 6 })
    }
    for (const da of drops) {
      const pr = project(da.pos, w, h, false)
      if (pr.visible) pins.push({ id: da.id, label: da.label, sub: da.sub, kind: 'cut', ...pr, dim: false, priority: 19 })
    }
    return pins
  }

  return (inp: StarMapSceneInput | null, w: number, h: number, moons: MoonTracker[], drops: DropAnchor[]): MapMarkerPin[] => {
    if (!inp || inp.focusStationId) return []
    const body = findBody(inp.focusBodyId)
    return body && body.kind !== 'star' ? bodyPins(inp, body, w, h, moons) : systemPins(inp, w, h, drops)
  }
}
