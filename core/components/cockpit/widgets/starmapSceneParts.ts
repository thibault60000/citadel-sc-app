import type { Group, LineBasicMaterial, Mesh, ShaderMaterial, Vector3 } from 'three'
import type { MapPoi } from '../../../lib/mapdata'
import type { Three } from '../holo/engine'
import type { DropAnchor, MoonTracker } from './starmapPins'
import { createFallbackStation, createStationShader, loadStationGeometry, type MapThemePalette } from './stationLoader'

export interface SceneBuildCtx {
  THREE: Three
  pal: MapThemePalette
  worldGroup: Group
  activeMaterials: ShaderMaterial[]
  activeDisposables: { dispose(): void }[]
  dropAnchors: DropAnchor[]
  moonMeshes: MoonTracker[]
  stationSpinners: { group: Group; speed: number }[]
  isAlive: () => boolean
}

export interface SceneBuildResult {
  targetDist: number
  targetPitch: number
  targetYaw: number
  qtPulsePath: { mats: LineBasicMaterial[]; ship: Mesh; samples: Vector3[] } | null
}

// Catalogue positions are drawn at this scale in the system view.
export const SYSTEM_SCALE = 0.55

export type StationKind = 'station' | 'commarray' | 'gate' | 'wreck'
export const stationKind = (kind: MapPoi['kind']): StationKind => (kind === 'gate' || kind === 'commarray' || kind === 'wreck' ? kind : 'station')

export function addLine(ctx: SceneBuildCtx, points: Vector3[], color: string, opacity: number, parent: Group = ctx.worldGroup): LineBasicMaterial {
  const { THREE } = ctx
  const geo = new THREE.BufferGeometry().setFromPoints(points)
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity })
  parent.add(new THREE.Line(geo, mat))
  ctx.activeDisposables.push(geo, mat)
  return mat
}

export function addOrbitRing(ctx: SceneBuildCtx, radius: number, colorHex: string, opacity = 0.22, parent: Group = ctx.worldGroup, ticks = false) {
  const { THREE } = ctx
  const pts: Vector3[] = []
  for (let i = 0; i <= 112; i++) {
    const a = (i / 112) * Math.PI * 2
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius))
  }
  addLine(ctx, pts, colorHex, opacity, parent)
  if (!ticks) return
  const tPts: Vector3[] = []
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const rIn = radius - (i % 6 === 0 ? 0.12 : 0.05)
    tPts.push(new THREE.Vector3(Math.cos(a) * rIn, 0, Math.sin(a) * rIn), new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius))
  }
  const tGeo = new THREE.BufferGeometry().setFromPoints(tPts)
  const tMat = new THREE.LineBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: opacity * 1.4 })
  parent.add(new THREE.LineSegments(tGeo, tMat))
  ctx.activeDisposables.push(tGeo, tMat)
}

export function mountStation3D(ctx: SceneBuildCtx, poiId: string, kind: StationKind, pos: [number, number, number], size: number, closeUp = false) {
  const { THREE, pal } = ctx
  const holder = new THREE.Group()
  holder.position.set(pos[0], pos[1], pos[2])
  const accent = kind === 'gate' ? pal.amber : pal.cyan
  const mat = createStationShader(THREE, accent, pal.ink, closeUp)
  ctx.activeMaterials.push(mat)
  ctx.activeDisposables.push(mat)
  const fb = createFallbackStation(THREE, kind, mat)
  fb.group.scale.setScalar(size)
  holder.add(fb.group)
  ctx.activeDisposables.push(...fb.disposables)
  if (!closeUp) {
    const rGeo = new THREE.RingGeometry(size * 1.15, size * 1.32, 24)
    const rMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    const rMesh = new THREE.Mesh(rGeo, rMat)
    rMesh.rotation.x = -Math.PI / 2
    holder.add(rMesh)
    ctx.activeDisposables.push(rGeo, rMat)
  }
  ctx.worldGroup.add(holder)
  ctx.stationSpinners.push({ group: holder, speed: closeUp ? 0.14 : 0.25 })
  void loadStationGeometry(poiId).then((geo) => {
    if (!geo || !ctx.isAlive()) {
      geo?.dispose()
      return
    }
    holder.remove(fb.group)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.scale.setScalar(size)
    holder.add(mesh)
    ctx.activeDisposables.push(geo)
  })
}
