import {
  BODIES,
  DEFAULT_DRIVE,
  POIS,
  SYSTEMS,
  type CelestialBody,
  type MapPoi,
  type QuantumDrive,
  type RouteLeg,
  type RouteNode,
  type RouteOption,
  type SysId,
} from './mapCatalog'

type Vec3 = [number, number, number]

export const findBody = (id: string | null | undefined): CelestialBody | null => BODIES.find((b) => b.id === id) ?? null
export const findPoi = (id: string | null | undefined): MapPoi | null => POIS.find((p) => p.id === id) ?? null

const EPOCH_MS = Date.UTC(2020, 0, 1, 0, 0, 0)
export function subSolarLon(body: CelestialBody, nowMs = Date.now()): number {
  const hours = (nowMs - EPOCH_MS) / 3_600_000
  const rotDeg = ((hours / Math.max(0.5, body.rotHours)) * 360 + body.rotOffset) % 360
  const starAngle = (Math.atan2(-body.z, -body.x) * 180) / Math.PI
  let lon = (starAngle - rotDeg) % 360
  if (lon > 180) lon -= 360
  if (lon < -180) lon += 360
  return lon
}

// Slightly below zero: twilight still counts as day.
export function isDayAt(body: CelestialBody, lat: number, lon: number, nowMs = Date.now()): boolean {
  const sunLon = subSolarLon(body, nowMs)
  const dLon = ((lon - sunLon) * Math.PI) / 180
  const latRad = (lat * Math.PI) / 180
  return Math.cos(latRad) * Math.cos(dLon) > -0.05
}

// Y is up.
export function latLonToVec3(lat: number, lon: number, r = 1): Vec3 {
  const phi = ((90 - lat) * Math.PI) / 180
  const theta = ((lon + 180) * Math.PI) / 180
  return [-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)]
}

// In the game's planet space, Z is up. Positions are in metres.
export function xyzToLatLon(x: number, y: number, z: number): { lat: number; lon: number; altKm: number } {
  const r = Math.hypot(x, y, z) || 1
  const lat = (Math.asin(Math.max(-1, Math.min(1, z / r))) * 180) / Math.PI
  const lon = (Math.atan2(y, x) * 180) / Math.PI
  return { lat, lon, altKm: r / 1000 }
}

// The path goes from the system to the room, so the last match is the most precise.
export function resolveLocation(path: string[]): { sys: SysId; body: CelestialBody | null; poi: MapPoi | null } {
  // Gateways share their names across systems: the one of the current system comes first.
  const home = SYSTEMS.find((s) => path[0]?.toLowerCase().startsWith(s.id))?.id
  const pois = [...POIS].sort((a, b) => Number(b.sys === home) - Number(a.sys === home))
  for (let i = path.length - 1; i >= 0; i--) {
    const seg = path[i]?.toLowerCase().trim()
    if (!seg) continue
    const poi = pois.find((p) => seg.includes(p.id) || seg.includes(p.name.toLowerCase()) || p.aliases?.some((a) => seg.includes(a)))
    if (poi) {
      return { sys: poi.sys, body: findBody(poi.body), poi }
    }
    const body = BODIES.find((b) => b.kind !== 'star' && (seg.includes(b.id) || seg.includes(b.name.toLowerCase()) || b.aliases?.some((a) => seg.includes(a))))
    if (body) return { sys: body.sys, body, poi: null }
  }
  const joined = path.join(' ').toLowerCase()
  const sys: SysId = joined.includes('pyro') ? 'pyro' : joined.includes('nyx') ? 'nyx' : 'stanton'
  return { sys, body: null, poi: null }
}

// Surface places that are the only armistice zone of their body. There, the game can stop at the body's name.
const ONLY_ARMISTICE: Record<string, string> = { delamar: 'levski' }

export function locationOf(loc: { path: string[]; armistice: boolean } | null | undefined) {
  const here = resolveLocation(loc?.path ?? [])
  if (here.poi || !here.body || !loc?.armistice) return here
  return { ...here, poi: findPoi(ONLY_ARMISTICE[here.body.id]) }
}

export function computeRoute(
  from: { sys: SysId; x: number; z: number; name: string },
  to: { sys: SysId; x: number; z: number; name: string },
): { legs: string[]; distMkm: number; etaSec: number } {
  if (from.sys === to.sys) {
    const d = Math.max(0.2, Math.hypot(to.x - from.x, to.z - from.z) * 1.45)
    return { legs: [from.name, to.name], distMkm: d, etaSec: Math.round(14 + d * 4.4) }
  }
  const gateName = to.sys === 'pyro' ? 'Pyro Gateway' : to.sys === 'nyx' ? 'Nyx Gateway' : 'Stanton Gateway'
  const d = 42 + Math.hypot(from.x, from.z) * 0.9 + Math.hypot(to.x, to.z) * 0.9
  return { legs: [from.name, gateName, to.name], distMkm: d, etaSec: Math.round(55 + d * 4.2) }
}

const MKM_SCALE = 1.45
const JUMP_TUNNEL_SEC = 90

export function resolveNode(id: string): RouteNode | null {
  const b = findBody(id)
  if (b && b.kind !== 'star') {
    const parent = findBody(b.parent)
    const vx = parent ? parent.x + b.x * 0.24 : b.x
    const vz = parent ? parent.z + b.z * 0.24 : b.z
    const px = parent ? parent.x * MKM_SCALE + b.x * 0.032 : b.x * MKM_SCALE
    const pz = parent ? parent.z * MKM_SCALE + b.z * 0.032 : b.z * MKM_SCALE
    return {
      id: b.id,
      name: b.name,
      sys: b.sys,
      bodyId: b.id,
      planetId: parent ? parent.id : b.id,
      vx,
      vz,
      pos: [px, 0, pz],
      kind: b.kind,
    }
  }
  const p = findPoi(id)
  if (!p) return null
  if (p.body) {
    const bn = resolveNode(p.body)
    if (!bn) return null
    const bodyObj = findBody(p.body)
    const rMkm = ((bodyObj?.radiusKm ?? 500) * (1 + (p.orbitAlt ?? 0))) / 1_000_000
    const [lx, ly, lz] = latLonToVec3(p.lat ?? 0, p.lon ?? 0, rMkm)
    return {
      id: p.id,
      name: p.name,
      sys: p.sys,
      bodyId: p.body,
      planetId: bn.planetId,
      vx: bn.vx,
      vz: bn.vz,
      pos: [bn.pos[0] + lx, bn.pos[1] + ly, bn.pos[2] + lz],
      kind: p.kind,
    }
  }
  const x = p.x ?? 0
  const z = p.z ?? 0
  const [vx, vz] = p.drawAt ?? [x, z]
  return {
    id: p.id,
    name: p.name,
    sys: p.sys,
    bodyId: null,
    planetId: null,
    vx,
    vz,
    pos: [x * MKM_SCALE, 0, z * MKM_SCALE],
    kind: p.kind,
  }
}

const vDist = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
const vLerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

function angleDeg(origin: Vec3, a: Vec3, b: Vec3): number {
  const ux = a[0] - origin[0]
  const uy = a[1] - origin[1]
  const uz = a[2] - origin[2]
  const vx = b[0] - origin[0]
  const vy = b[1] - origin[1]
  const vz = b[2] - origin[2]
  const denom = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1
  const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / denom))
  return (Math.acos(cos) * 180) / Math.PI
}

function lineClearsStar(a: Vec3, b: Vec3, minClearMkm = 1.6): boolean {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const len2 = dx * dx + dy * dy + dz * dz || 1
  const t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy + a[2] * dz) / len2))
  return Math.hypot(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t) > minClearMkm
}

function distPointToSeg(p: Vec3, a: Vec3, b: Vec3): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const len2 = dx * dx + dy * dy + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / len2))
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dy * t), p[2] - (a[2] + dz * t))
}

// Short jumps never reach top speed.
export function jumpTimeSec(distMkm: number, drive: QuantumDrive = DEFAULT_DRIVE): number {
  const km = Math.max(0, distMkm) * 1_000_000
  const accel = (drive.a1 + drive.a2) / 2
  const v = drive.kms
  const travel = km < (v * v) / accel ? 2 * Math.sqrt(km / accel) : km / v + v / accel
  return drive.spool + travel
}

// Flown at about 0.9 km/s.
const flightTimeSec = (distMkm: number) => Math.max(20, (distMkm * 1_000_000) / 0.9)

export function legTimeSec(leg: RouteLeg, drive: QuantumDrive): number {
  if (leg.jump) return JUMP_TUNNEL_SEC
  return leg.fly ? flightTimeSec(leg.distMkm) : jumpTimeSec(leg.distMkm, drive)
}

export function routeTimeSec(legs: RouteLeg[], drive: QuantumDrive = DEFAULT_DRIVE): number {
  return legs.reduce((sum, leg, i) => {
    const prev = legs[i - 1]
    const cooling = !leg.jump && !leg.fly && prev && !prev.jump && !prev.fly
    return sum + legTimeSec(leg, drive) + (cooling ? drive.cool : 0)
  }, 0)
}

export function formatDistMkm(mkm: number): string {
  if (mkm < 1) {
    const km = Math.round(mkm * 1_000_000)
    if (km < 2000) return `${km.toLocaleString('en-US')} km`
    return `${(Math.round(km / 100) * 100).toLocaleString('en-US')} km`
  }
  return `${mkm.toFixed(mkm >= 10 ? 1 : 2)} Mkm`
}

export function formatEtaSec(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s} s`
  if (s < 3600) {
    const m = Math.floor(s / 60)
    const rem = s % 60
    return rem > 0 && s < 600 ? `${m} min ${rem} s` : `${m} min`
  }
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  return `${h} h ${m} min`
}

const GATE_LINKS: Record<string, { outGate: string; inGate: string; nextSys: SysId }[]> = {
  'stanton->pyro': [{ outGate: 'jp-stanton-pyro', inGate: 'jp-pyro-stanton', nextSys: 'pyro' }],
  'pyro->stanton': [{ outGate: 'jp-pyro-stanton', inGate: 'jp-stanton-pyro', nextSys: 'stanton' }],
  'pyro->nyx': [{ outGate: 'jp-pyro-nyx', inGate: 'jp-nyx-pyro', nextSys: 'nyx' }],
  'nyx->pyro': [{ outGate: 'jp-nyx-pyro', inGate: 'jp-pyro-nyx', nextSys: 'pyro' }],
  'stanton->nyx': [{ outGate: 'jp-stanton-nyx', inGate: 'jp-nyx-stanton', nextSys: 'nyx' }],
  'nyx->stanton': [{ outGate: 'jp-nyx-stanton', inGate: 'jp-stanton-nyx', nextSys: 'stanton' }],
}

function makeDirectLeg(a: RouteNode, b: RouteNode): RouteLeg {
  const d = vDist(a.pos, b.pos)
  const sameBody = a.bodyId !== null && a.bodyId === b.bodyId
  const fly = sameBody && d * 1_000_000 < 150
  return {
    a: a.id,
    b: b.id,
    aName: a.name,
    bName: b.name,
    sys: a.sys,
    distMkm: Math.max(fly ? 0.0001 : 0.001, d),
    aVis: [a.vx, 0.2, a.vz],
    bVis: [b.vx, 0.2, b.vz],
    fly: fly || undefined,
  }
}

function directLegs(fromId: string, toId: string): RouteLeg[] | null {
  const a = resolveNode(fromId)
  const b = resolveNode(toId)
  if (!a || !b || a.id === b.id) return null
  if (a.sys === b.sys) return [makeDirectLeg(a, b)]

  const chain = GATE_LINKS[`${a.sys}->${b.sys}`]
  if (!chain) return null
  const legs: RouteLeg[] = []
  let cur = a
  for (const hop of chain) {
    const outG = resolveNode(hop.outGate)
    const inG = resolveNode(hop.inGate)
    if (!outG || !inG) return null
    if (cur.id !== outG.id) legs.push(makeDirectLeg(cur, outG))
    legs.push({
      a: outG.id,
      b: inG.id,
      aName: outG.name,
      bName: inG.name,
      sys: cur.sys,
      distMkm: 0,
      aVis: [outG.vx, 0.2, outG.vz],
      bVis: [inG.vx, 0.2, inG.vz],
      jump: true,
    })
    cur = inG
  }
  if (cur.id !== b.id) legs.push(makeDirectLeg(cur, b))
  return legs
}

function computeDogleg(leg: RouteLeg): RouteLeg[] | null {
  if (leg.jump || leg.fly || leg.distMkm < 1.5) return null
  const a = resolveNode(leg.a)
  const b = resolveNode(leg.b)
  if (!a || !b || a.sys !== b.sys) return null

  const candidates: RouteNode[] = [
    ...BODIES.filter((x) => x.sys === a.sys && x.kind === 'planet').map((x) => resolveNode(x.id)),
    ...POIS.filter((x) => x.sys === a.sys && x.body === null && (x.kind === 'station' || x.kind === 'gate')).map((x) => resolveNode(x.id)),
  ].filter((x): x is RouteNode => x !== null)

  let best: { cost: number; legs: RouteLeg[] } | null = null
  for (const anc of candidates) {
    if (anc.id === a.id || anc.id === b.id || anc.id === a.planetId || anc.id === b.planetId) continue
    const dAnc = vDist(a.pos, anc.pos)
    const departAngle = angleDeg(a.pos, anc.pos, b.pos)
    if (dAnc < 2.0 || departAngle < 20 || departAngle > 120 || !lineClearsStar(a.pos, anc.pos, 1.4)) continue

    for (const frac of [0.25, 0.35, 0.45, 0.55, 0.65, 0.75]) {
      const dropPos = vLerp(a.pos, anc.pos, frac)
      const approachAngle = angleDeg(b.pos, a.pos, dropPos)
      const d1 = dAnc * frac
      const leftMkm = dAnc * (1 - frac)
      const d2 = vDist(dropPos, b.pos)
      if (approachAngle < 20 || approachAngle > 130 || leftMkm < 1.0 || d1 < 0.6 || d2 < 0.6 || !lineClearsStar(dropPos, b.pos, 1.4)) {
        continue
      }
      const cost = (d1 + d2) * (anc.kind === 'gate' ? 1.15 : 1.0)
      if (!best || cost < best.cost) {
        const dropVis = vLerp(leg.aVis, [anc.vx, 0.2, anc.vz], frac)
        best = {
          cost,
          legs: [
            {
              a: a.id,
              b: anc.id,
              aName: a.name,
              bName: anc.name,
              sys: a.sys,
              distMkm: d1,
              aVis: leg.aVis,
              bVis: dropVis,
              cut: { frac, leftMkm, anchorVis: [anc.vx, 0.2, anc.vz], dropVis, dropPos },
            },
            {
              a: anc.id,
              b: b.id,
              aName: `Cut point (${anc.name})`,
              bName: b.name,
              sys: a.sys,
              distMkm: d2,
              aVis: dropVis,
              bVis: leg.bVis,
              fromDrop: true,
            },
          ],
        }
      }
    }
  }
  return best ? best.legs : null
}

export function planRoutes(stops: string[]): RouteOption[] {
  const clean = stops.filter((id, i, arr) => id && id !== arr[i - 1])
  if (clean.length < 2) return []

  const directAll: RouteLeg[] = []
  for (let i = 0; i < clean.length - 1; i++) {
    const seg = directLegs(clean[i], clean[i + 1])
    if (!seg) return []
    directAll.push(...seg)
  }
  if (!directAll.length) return []

  const hasPyro = directAll.some((l) => l.sys === 'pyro' || resolveNode(l.b)?.sys === 'pyro')
  const starBlocked = directAll.some((l) => {
    if (l.jump || l.fly) return false
    const a = resolveNode(l.a)
    const b = resolveNode(l.b)
    return a && b ? !lineClearsStar(a.pos, b.pos, 1.4) : false
  })
  const shortHop = directAll.length === 1 && (directAll[0].fly || directAll[0].distMkm < 0.5)

  const fastNotes = [
    shortHop
      ? 'Short local hop: you’re already here.'
      : clean.length > 2
        ? 'Direct legs, one after another.'
        : 'Straight line: the fastest, and the most watched.',
  ]
  if (starBlocked) fastNotes.push('The star blocks the line: an intermediate stop will be needed.')
  if (hasPyro) fastNotes.push('Pyro is lawless: stay sharp.')

  const opts: RouteOption[] = [
    {
      key: 'fast',
      title: 'FASTEST',
      notes: fastNotes,
      legs: directAll,
      totalMkm: directAll.reduce((s, l) => s + l.distMkm, 0),
      starBlocked,
      hasPyro,
    },
  ]

  let dogCount = 0
  const quietLegs = directAll.flatMap((l) => {
    if (l.jump || l.fly || l.distMkm < 1.5) return [l]
    const dl = computeDogleg(l)
    if (dl) {
      dogCount++
      return dl
    }
    return [l]
  })

  if (dogCount > 0) {
    opts.push({
      key: 'quiet',
      title: 'AVOID PIRATES',
      notes: ['Aim aside, cut the Quantum on the way, then jump to the target: less risk of interdiction.'],
      legs: quietLegs,
      totalMkm: quietLegs.reduce((s, l) => s + l.distMkm, 0),
      starBlocked: false,
      hasPyro,
    })
  }
  return opts
}

interface Danger {
  id: string
  bodyId: string | null
  location: string
  kind: string
}

const LANE = /→|->/

function planetNamed(place: string): string | null {
  const { body } = resolveLocation([place])
  return body?.parent ?? body?.id ?? null
}

function nodeOf(danger: Danger): RouteNode | null {
  if (danger.bodyId) return resolveNode(danger.bodyId)
  const { poi, body } = resolveLocation([danger.location])
  const id = poi?.id ?? body?.id
  return id ? resolveNode(id) : null
}

// An interdiction only catches the direct lanes. A cut leg goes around it.
function isOnLane(danger: Danger, legs: RouteLeg[]): boolean {
  const ends = danger.location.split(LANE).map((s) => s.trim())
  const from = ends.length === 2 ? planetNamed(ends[0]) : null
  const to = ends.length === 2 ? planetNamed(ends[1]) : null
  const target = danger.bodyId ?? resolveLocation([danger.location]).body?.id
  const near = target ? resolveNode(target) : null
  return legs.some((leg) => {
    if (leg.jump || leg.fly || leg.cut || leg.fromDrop) return false
    const a = resolveNode(leg.a)
    const b = resolveNode(leg.b)
    if (!a || !b) return false
    if (from && to) return (a.planetId === from && b.planetId === to) || (a.planetId === to && b.planetId === from)
    return near !== null && (a.planetId === near.planetId || b.planetId === near.planetId)
  })
}

function passesBy(node: RouteNode, leg: RouteLeg): boolean {
  if (leg.jump || leg.sys !== node.sys) return false
  const a = resolveNode(leg.a)
  const b = resolveNode(leg.b)
  if (!a || !b) return false
  if (node.id === a.id || node.id === b.id) return true
  if (node.planetId && (node.planetId === a.planetId || node.planetId === b.planetId)) return true
  const start = leg.fromDrop ? (leg.aVis.map((v) => v * MKM_SCALE) as Vec3) : a.pos
  const end = leg.cut ? leg.cut.dropPos : b.pos
  return distPointToSeg(node.pos, start, end) < 3.0
}

export function findDangersOnRoute<T extends Danger>(legs: RouteLeg[], dangers: T[]): T[] {
  if (!legs.length) return []
  return dangers.filter((d) => {
    if (d.kind === 'interdiction' || d.location.split(LANE).length === 2) return isOnLane(d, legs)
    const node = nodeOf(d)
    return node !== null && legs.some((leg) => passesBy(node, leg))
  })
}
