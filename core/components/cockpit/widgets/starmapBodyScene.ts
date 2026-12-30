import type { Vector3 } from 'three'
import { BODIES, latLonToVec3, POIS, resolveNode, subSolarLon, type CelestialBody, type RouteLeg } from '../../../lib/mapdata'
import type { StarMapSceneInput } from './starmap3d'
import { addLine, addOrbitRing, mountStation3D, stationKind, type SceneBuildCtx, type SceneBuildResult } from './starmapSceneParts'
import { atmosphereMaterial, cloudShader, HAS_CLOUDS, planetShader } from './starmapShaders'

function addGlobe(ctx: SceneBuildCtx, body: CelestialBody, sun: Vector3, showGrid: boolean) {
  const { THREE, pal, worldGroup } = ctx
  const relief = body.biome === 'gas' ? 0 : 0.042
  const globeGeo = new THREE.SphereGeometry(1, 72, 48)
  const pMat = planetShader(THREE, body, showGrid, pal, relief)
  pMat.uniforms.uSunDir.value.copy(sun)
  worldGroup.add(new THREE.Mesh(globeGeo, pMat))
  ctx.activeMaterials.push(pMat)
  ctx.activeDisposables.push(globeGeo, pMat)

  if (HAS_CLOUDS.has(body.id)) {
    const clGeo = new THREE.SphereGeometry(1.052, 32, 24)
    const clMat = cloudShader(THREE, body.atmoColor)
    clMat.uniforms.uSunDir.value.copy(sun)
    worldGroup.add(new THREE.Mesh(clGeo, clMat))
    ctx.activeMaterials.push(clMat)
    ctx.activeDisposables.push(clGeo, clMat)
  }

  const atmoGeo = new THREE.SphereGeometry(1.115, 32, 24)
  const atmoMat = atmosphereMaterial(THREE, pal.isPhosphor ? pal.green : body.atmoColor)
  worldGroup.add(new THREE.Mesh(atmoGeo, atmoMat))
  ctx.activeDisposables.push(atmoGeo, atmoMat)

  if (!body.hasRings) return
  addPlanetRing(ctx, 1.36, 1.66, body.atmoColor, 0.24)
  addPlanetRing(ctx, 1.7, 1.96, pal.cyan, 0.14)
}

function addPlanetRing({ THREE, worldGroup, activeDisposables }: SceneBuildCtx, inner: number, outer: number, color: string, opacity: number) {
  const geo = new THREE.RingGeometry(inner, outer, 72)
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, side: THREE.DoubleSide })
  const ring = new THREE.Mesh(geo, mat)
  ring.rotation.x = Math.PI / 2 - 0.14
  worldGroup.add(ring)
  activeDisposables.push(geo, mat)
}

function addOrbitalStations(ctx: SceneBuildCtx, body: CelestialBody) {
  for (const st of POIS) {
    if (st.body !== body.id || !st.orbitAlt || (st.kind !== 'station' && st.kind !== 'commarray' && st.kind !== 'wreck')) continue
    const pos = latLonToVec3(st.lat ?? 10, st.lon ?? -20, 1.04 + st.orbitAlt)
    mountStation3D(ctx, st.id, stationKind(st.kind), pos, st.kind === 'commarray' ? 0.085 : 0.135, false)
  }
}

function addMoons(ctx: SceneBuildCtx, moons: CelestialBody[], sun: Vector3) {
  const { THREE, pal, worldGroup } = ctx
  moons.forEach((m, idx) => {
    const orbR = 2.08 + idx * 0.42
    addOrbitRing(ctx, orbR, pal.cyan, 0.18)
    const mGeo = new THREE.SphereGeometry(0.115, 24, 18)
    const mMat = planetShader(THREE, m, false, pal)
    mMat.uniforms.uSunDir.value.copy(sun)
    const g = new THREE.Group()
    g.add(new THREE.Mesh(mGeo, mMat))
    const ang = (idx / Math.max(1, moons.length)) * Math.PI * 2 + 0.55
    g.position.set(Math.cos(ang) * orbR, (idx % 2 === 0 ? 1 : -1) * 0.16, Math.sin(ang) * orbR)
    worldGroup.add(g)
    ctx.moonMeshes.push({ body: m, group: g, angle: ang, speed: 0.04 / (idx + 1), r: orbR })
    ctx.activeMaterials.push(mMat)
    ctx.activeDisposables.push(mGeo, mMat)
  })
}

function addRouteOnBody(ctx: SceneBuildCtx, body: CelestialBody, legs: RouteLeg[], doneIdx: number) {
  const { THREE, pal } = ctx
  const bodyMatch = (nodeId: string) => {
    const n = resolveNode(nodeId)
    return n ? n.bodyId === body.id || n.planetId === body.id : false
  }
  const surfacePoint = (nodeId: string) => {
    const poi = POIS.find((p) => p.id === nodeId && p.body === body.id)
    if (!poi) return null
    const [px, py, pz] = latLonToVec3(poi.lat ?? 0, poi.lon ?? 0, 1.03 + (poi.orbitAlt ?? 0))
    return new THREE.Vector3(px, py, pz)
  }

  legs.forEach((leg, li) => {
    if (leg.jump) return
    const aOn = !leg.fromDrop && bodyMatch(leg.a)
    const bOn = !leg.cut && bodyMatch(leg.b)
    if (!aOn && !bOn) return
    const done = li <= doneIdx
    const color = done ? pal.ink : pal.green
    if (aOn && bOn) {
      const pA = surfacePoint(leg.a) ?? new THREE.Vector3(0, 1.06, 0)
      const pB = surfacePoint(leg.b) ?? new THREE.Vector3(1.06, 0, 0)
      if (pA.distanceTo(pB) <= 0.05) return
      const curve = new THREE.QuadraticBezierCurve3(pA, pA.clone().add(pB).normalize().multiplyScalar(1.38), pB)
      addLine(ctx, curve.getPoints(28), color, done ? 0.35 : 0.95)
      return
    }
    const dir = new THREE.Vector3(
      aOn ? leg.bVis[0] - leg.aVis[0] : leg.aVis[0] - leg.bVis[0],
      0.25,
      aOn ? leg.bVis[2] - leg.aVis[2] : leg.aVis[2] - leg.bVis[2],
    )
    if (dir.lengthSq() < 0.001) dir.set(1, 0.2, 0.5)
    dir.normalize()
    const start = (aOn ? surfacePoint(leg.a) : surfacePoint(leg.b)) ?? dir.clone().multiplyScalar(1.12)
    const end = dir.clone().multiplyScalar(3.4)
    const curve = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(end, 0.5).normalize().multiplyScalar(1.9), end)
    addLine(ctx, curve.getPoints(24), color, done ? 0.32 : 0.92)
  })
}

export function buildBodyScene(ctx: SceneBuildCtx, inp: StarMapSceneInput, body: CelestialBody): SceneBuildResult {
  const sunLon = subSolarLon(body)
  const sun = new ctx.THREE.Vector3(...latLonToVec3(12, sunLon, 1)).normalize()
  addGlobe(ctx, body, sun, inp.filters.grid)
  if (inp.filters.oms) addOrbitRing(ctx, 1.48, ctx.pal.cyan, 0.24, ctx.worldGroup, true)

  if (inp.filters.stations) addOrbitalStations(ctx, body)
  const moons = BODIES.filter((b) => b.parent === body.id)
  addMoons(ctx, moons, sun)
  addRouteOnBody(ctx, body, inp.routeLegs, inp.routeDoneIdx)
  return { targetDist: moons.length ? 3.85 : 3.35, targetPitch: 0.28, targetYaw: ((sunLon + 90) * Math.PI) / 180, qtPulsePath: null }
}
