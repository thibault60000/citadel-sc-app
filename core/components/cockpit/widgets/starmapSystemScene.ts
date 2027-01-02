import type { LineBasicMaterial, Vector3 } from 'three'
import { BODIES, formatDistMkm, POIS, resolveNode, type CelestialBody, type RouteLeg } from '../../../lib/mapdata'
import type { StarMapSceneInput } from './starmap3d'
import { addLine, addOrbitRing, mountStation3D, SYSTEM_SCALE, type SceneBuildCtx, type SceneBuildResult } from './starmapSceneParts'
import { planetShader, starGlowMaterial } from './starmapShaders'

type RoutePath = { mats: LineBasicMaterial[]; samples: Vector3[] }

function addStar(ctx: SceneBuildCtx, star: CelestialBody) {
  const { THREE, pal, worldGroup } = ctx
  const sGeo = new THREE.SphereGeometry(star.visR * 0.56, 32, 24)
  const sMat = new THREE.MeshBasicMaterial({ color: pal.isPhosphor ? pal.green : star.color })
  worldGroup.add(new THREE.Mesh(sGeo, sMat))
  const glowGeo = new THREE.SphereGeometry(star.visR * 1.78, 32, 24)
  const glowMat = starGlowMaterial(THREE, pal.isPhosphor ? pal.green : star.atmoColor)
  worldGroup.add(new THREE.Mesh(glowGeo, glowMat))
  ctx.activeDisposables.push(sGeo, sMat, glowGeo, glowMat)
}

function addPlanets(ctx: SceneBuildCtx, sysBodies: CelestialBody[]) {
  const { THREE, pal, worldGroup } = ctx
  for (const b of sysBodies) {
    if (b.kind !== 'planet') continue
    addOrbitRing(ctx, b.orbit * SYSTEM_SCALE, pal.cyan, 0.22)
    const pGeo = new THREE.SphereGeometry(b.visR * 0.68, 28, 20)
    const pMat = planetShader(THREE, b, false, pal)
    pMat.uniforms.uSunDir.value.set(-b.x, 0.25, -b.z).normalize()
    const mesh = new THREE.Mesh(pGeo, pMat)
    mesh.position.set(b.x * SYSTEM_SCALE, 0, b.z * SYSTEM_SCALE)
    worldGroup.add(mesh)
    ctx.activeMaterials.push(pMat)
    ctx.activeDisposables.push(pGeo, pMat)
    sysBodies
      .filter((m) => m.parent === b.id)
      .forEach((m, i) => {
        const ang = i * 1.7 + 0.4
        const mr = b.visR * 0.68 + 0.55 + i * 0.28
        const mg = new THREE.SphereGeometry(0.18, 12, 10)
        const mm = new THREE.MeshBasicMaterial({ color: m.color })
        const mo = new THREE.Mesh(mg, mm)
        mo.position.set(b.x * SYSTEM_SCALE + Math.cos(ang) * mr, 0, b.z * SYSTEM_SCALE + Math.sin(ang) * mr)
        worldGroup.add(mo)
        ctx.activeDisposables.push(mg, mm)
      })
  }
}

// Curved line between two points of the system, raised in the middle.
function arc(ctx: SceneBuildCtx, from: Vector3, to: Vector3, maxRise: number, rise: number, steps: number): Vector3[] {
  const mid = from.clone().lerp(to, 0.5)
  mid.y += Math.min(maxRise, from.distanceTo(to) * rise)
  return new ctx.THREE.QuadraticBezierCurve3(from, mid, to).getPoints(steps)
}

function addDropPoint(ctx: SceneBuildCtx, cut: NonNullable<RouteLeg['cut']>, toV: Vector3, i: number, bName: string) {
  const { THREE, pal, worldGroup } = ctx
  const ancV = new THREE.Vector3(cut.anchorVis[0] * SYSTEM_SCALE, 0.28, cut.anchorVis[2] * SYSTEM_SCALE)
  addLine(ctx, [toV, ancV], pal.green, 0.28)
  const dGeo = new THREE.OctahedronGeometry(0.42, 0)
  const dMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.amber) })
  const dMesh = new THREE.Mesh(dGeo, dMat)
  dMesh.position.copy(toV)
  const rGeo = new THREE.RingGeometry(0.62, 0.86, 28)
  const rMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.amber), transparent: true, opacity: 0.8, side: THREE.DoubleSide })
  const rMesh = new THREE.Mesh(rGeo, rMat)
  rMesh.rotation.x = -Math.PI / 2
  rMesh.position.copy(toV)
  worldGroup.add(dMesh, rMesh)
  ctx.activeDisposables.push(dGeo, dMat, rGeo, rMat)
  ctx.dropAnchors.push({ id: `cut-${i}`, label: 'CUT QT', sub: `${formatDistMkm(cut.leftMkm)} before ${bName}`, pos: toV.clone() })
}

function addRoute(ctx: SceneBuildCtx, inp: StarMapSceneInput, color: string): RoutePath {
  const { THREE, pal } = ctx
  const path: RoutePath = { mats: [], samples: [] }
  inp.routeLegs.forEach((leg, i) => {
    if (leg.jump || leg.sys !== inp.sys) return
    const done = i <= inp.routeDoneIdx
    const fromV = new THREE.Vector3(leg.aVis[0] * SYSTEM_SCALE, 0.28, leg.aVis[2] * SYSTEM_SCALE)
    const toV = new THREE.Vector3(leg.bVis[0] * SYSTEM_SCALE, 0.28, leg.bVis[2] * SYSTEM_SCALE)
    if (fromV.distanceTo(toV) < 0.08) return
    const pts = arc(ctx, fromV, toV, 2.6, 0.09, 32)
    const mat = addLine(ctx, pts, done ? pal.ink : color, done ? 0.28 : 0.96)
    if (!done) {
      path.mats.push(mat)
      path.samples.push(...pts)
    }
    if (leg.cut) addDropPoint(ctx, leg.cut, toV, i, leg.bName)
  })
  return path
}

// With no planned route, a line from the current place to the target.
function addDirectLine(ctx: SceneBuildCtx, inp: StarMapSceneInput, color: string): RoutePath {
  const posOf = (id: string | null) => {
    const n = id ? resolveNode(id) : null
    return n && n.sys === inp.sys ? new ctx.THREE.Vector3(n.vx * SYSTEM_SCALE, 0.28, n.vz * SYSTEM_SCALE) : null
  }
  const from = posOf(inp.hereBodyId)
  const to = posOf(inp.targetPoiId ?? inp.targetBodyId)
  if (!from || !to || from.distanceTo(to) <= 0.2) return { mats: [], samples: [] }
  const samples = arc(ctx, from, to, 3.5, 0.14, 36)
  return { mats: [addLine(ctx, samples, color, 0.9)], samples }
}

function addRouteShip({ THREE, pal, worldGroup, activeDisposables }: SceneBuildCtx, path: RoutePath): SceneBuildResult['qtPulsePath'] {
  if (path.samples.length < 2) return null
  const geo = new THREE.OctahedronGeometry(0.36, 0)
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.ink) })
  const ship = new THREE.Mesh(geo, mat)
  ship.position.copy(path.samples[0])
  worldGroup.add(ship)
  activeDisposables.push(geo, mat)
  return { ...path, ship }
}

export function buildSystemScene(ctx: SceneBuildCtx, inp: StarMapSceneInput): SceneBuildResult {
  const { pal, worldGroup } = ctx
  const sysBodies = BODIES.filter((b) => b.sys === inp.sys)
  const star = sysBodies.find((b) => b.kind === 'star')
  if (star) addStar(ctx, star)
  addOrbitRing(ctx, 23.5, pal.cyan, 0.14, worldGroup, true)
  addPlanets(ctx, sysBodies)

  for (const p of POIS) {
    if (p.sys !== inp.sys || p.body !== null) continue
    const at = resolveNode(p.id)!
    if (p.kind === 'station' && !inp.filters.stations) continue
    mountStation3D(
      ctx,
      p.id,
      p.kind === 'gate' ? 'gate' : 'station',
      [at.vx * SYSTEM_SCALE, 0.28, at.vz * SYSTEM_SCALE],
      p.kind === 'gate' ? 0.78 : 0.62,
      false,
    )
  }

  const color = inp.inQt ? pal.cyan : pal.green
  const hasRoute = inp.routeLegs.some((l) => !l.jump && l.sys === inp.sys)
  const path = hasRoute ? addRoute(ctx, inp, color) : addDirectLine(ctx, inp, color)
  return { targetDist: 57, targetPitch: 0.78, targetYaw: 0.22, qtPulsePath: addRouteShip(ctx, path) }
}
