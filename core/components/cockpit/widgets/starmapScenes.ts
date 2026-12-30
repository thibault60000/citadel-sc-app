import { findBody, findPoi, type MapPoi } from '../../../lib/mapdata'
import type { StarMapSceneInput } from './starmap3d'
import { buildBodyScene } from './starmapBodyScene'
import { addOrbitRing, mountStation3D, stationKind, type SceneBuildCtx, type SceneBuildResult } from './starmapSceneParts'
import { planetShader } from './starmapShaders'
import { buildSystemScene } from './starmapSystemScene'

function buildStationScene(ctx: SceneBuildCtx, station: MapPoi): SceneBuildResult {
  const { THREE, pal, worldGroup } = ctx
  const stKind = stationKind(station.kind)
  mountStation3D(ctx, station.id, stKind, [0, 0.08, 0], 1.18, true)
  const ped = new THREE.Group()
  ped.position.y = -0.95
  const ringCol = stKind === 'gate' ? pal.amber : pal.cyan
  addOrbitRing(ctx, 1.25, ringCol, 0.42, ped, true)
  addOrbitRing(ctx, 0.75, ringCol, 0.24, ped, false)
  addOrbitRing(ctx, 1.75, ringCol, 0.15, ped, false)
  worldGroup.add(ped)
  const parentB = findBody(station.body)
  if (parentB) {
    const bgGeo = new THREE.SphereGeometry(2.4, 36, 26)
    const bgMat = planetShader(THREE, parentB, false, pal)
    bgMat.uniforms.uSunDir.value.set(0.8, 0.4, 0.4).normalize()
    const bgMesh = new THREE.Mesh(bgGeo, bgMat)
    bgMesh.position.set(-4.6, -2.1, -6.2)
    worldGroup.add(bgMesh)
    ctx.activeMaterials.push(bgMat)
    ctx.activeDisposables.push(bgGeo, bgMat)
  }
  return { targetDist: 3.75, targetPitch: 0.34, targetYaw: 0.62, qtPulsePath: null }
}

export function buildStarMapScene(ctx: SceneBuildCtx, inp: StarMapSceneInput): SceneBuildResult {
  const station = findPoi(inp.focusStationId)
  if (station) return buildStationScene(ctx, station)
  const body = findBody(inp.focusBodyId)
  return body && body.kind !== 'star' ? buildBodyScene(ctx, inp, body) : buildSystemScene(ctx, inp)
}
