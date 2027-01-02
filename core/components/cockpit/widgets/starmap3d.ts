import type { Group, LineBasicMaterial, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three'
import { latLonToVec3, type CustomMarker, type RouteLeg, type SysId } from '../../../lib/mapdata'
import { loadThree } from '../holo/engine'
import { createPinProjector, type DropAnchor, type MoonTracker } from './starmapPins'
import { buildStarMapScene } from './starmapScenes'
import { createPinSync } from './starmapPinSync'
import { readThemePalette } from './starmapShaders'
import { starfield } from './starmapStars'

export interface MapMarkerPin {
  id: string
  label: string
  sub?: string
  kind:
    | 'planet'
    | 'moon'
    | 'city'
    | 'station'
    | 'outpost'
    | 'bunker'
    | 'dc'
    | 'commarray'
    | 'scrapyard'
    | 'cave'
    | 'wreck'
    | 'gate'
    | 'om'
    | 'you'
    | 'party'
    | 'mission'
    | 'custom'
    | 'danger'
    | 'cut'
  x: number
  y: number
  visible: boolean
  dim: boolean
  priority: number
  targetBodyId?: string
  stationPoiId?: string
  poiId?: string
}

export interface StarMapSceneInput {
  sys: SysId
  site?: string
  focusBodyId: string | null
  focusStationId: string | null
  hereBodyId: string | null
  // Coordinates the player read in the game. Without them, the marker sits on the place.
  hereLatLon: { lat: number; lon: number } | null
  herePoiId: string | null
  targetBodyId: string | null
  targetPoiId: string | null
  routeLegs: RouteLeg[]
  routeDoneIdx: number
  inQt: boolean
  filters: {
    stations: boolean
    outposts: boolean
    bunkers: boolean
    oms: boolean
    grid: boolean
    party: boolean
    missions: boolean
    dangers: boolean
  }
  partyPins: { id: string; label: string; bodyId: string | null; lat: number; lon: number }[]
  missionPins: { id: string; label: string; bodyId: string | null; lat: number; lon: number }[]
  customMarkers: CustomMarker[]
  dangerPins: { id: string; label: string; bodyId: string | null; lat: number; lon: number }[]
}

export interface StarMapController {
  setInput(input: StarMapSceneInput): void
  focusLatLon(lat: number, lon: number): void
  resetView(): void
  zoomBy(delta: number): void
  dispose(): void
}

// Zoom limits, turn rate in radians per second, then the distance and pitch after a reset.
const VIEWS = {
  station: { zoom: [1.55, 6.5], spin: 0.22, dist: 3.75, pitch: 0.34 },
  body: { zoom: [1.85, 7.5], spin: 0.055, dist: 3.6, pitch: 0.28 },
  system: { zoom: [14, 74], spin: 0.025, dist: 57, pitch: 0.78 },
}

function viewOf(inp: StarMapSceneInput | null): keyof typeof VIEWS {
  if (inp?.focusStationId) return 'station'
  return inp?.focusBodyId ? 'body' : 'system'
}

export async function createStarMap3D(
  canvas: HTMLCanvasElement,
  pinsContainer: HTMLDivElement | null,
  onPins: (pins: MapMarkerPin[]) => void,
): Promise<StarMapController | null> {
  const mods = await loadThree().catch(() => null)
  if (!mods) return null
  const { THREE } = mods

  let pal = readThemePalette(canvas)
  const renderer: WebGLRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setClearColor(new THREE.Color(pal.bg), 1)
  renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1))

  const scene: Scene = new THREE.Scene()
  const camera: PerspectiveCamera = new THREE.PerspectiveCamera(36, 1, 0.05, 420)
  const collectPins = createPinProjector(THREE, camera)

  const stars = starfield(THREE, pal.ink)
  scene.add(stars)

  const worldGroup: Group = new THREE.Group()
  scene.add(worldGroup)

  let curInput: StarMapSceneInput | null = null
  let builtKey = ''
  let buildGen = 0
  let activeMaterials: ShaderMaterial[] = []
  let activeDisposables: { dispose(): void }[] = []
  let qtPulsePath: { mats: LineBasicMaterial[]; ship: Mesh; samples: Vector3[] } | null = null
  let dropAnchors: DropAnchor[] = []
  let moonMeshes: MoonTracker[] = []
  let stationSpinners: { group: Group; speed: number }[] = []

  let yaw = 0.42
  let pitch = 0.42
  let dist = 3.55
  let targetYaw = yaw
  let targetPitch = pitch
  let targetDist = dist
  let disposed = false
  // The spot the globe was turned to. It stops spinning there, or the spot would go round to the far side.
  let held: { lat: number; lon: number; body: string | null } | null = null

  const aimAt = (lat: number, lon: number) => {
    const [x, y, z] = latLonToVec3(lat, lon, 1)
    targetYaw = Math.atan2(x, z)
    targetPitch = Math.max(-1.1, Math.min(1.1, Math.asin(Math.max(-1, Math.min(1, y)))))
  }

  const clearWorld = () => {
    buildGen++
    while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0])
    activeDisposables.forEach((d) => d.dispose())
    activeDisposables = []
    activeMaterials = []
    qtPulsePath = null
    dropAnchors = []
    moonMeshes = []
    stationSpinners = []
  }

  const buildScene = (inp: StarMapSceneInput) => {
    clearWorld()
    pal = readThemePalette(canvas)
    renderer.setClearColor(new THREE.Color(pal.bg), 1)
    stars.material.color.set(pal.ink)
    const gen = buildGen
    const res = buildStarMapScene(
      {
        THREE,
        pal,
        worldGroup,
        activeMaterials,
        activeDisposables,
        dropAnchors,
        moonMeshes,
        stationSpinners,
        isAlive: () => gen === buildGen && !disposed,
      },
      inp,
    )
    targetDist = res.targetDist
    targetPitch = res.targetPitch
    targetYaw = res.targetYaw
    qtPulsePath = res.qtPulsePath
    if (held && held.body === inp.focusBodyId && !inp.focusStationId) aimAt(held.lat, held.lon)
    else held = null
  }

  let themeSig = ''
  const gridEl = canvas.closest('.bd-grid')
  const mo = gridEl
    ? new MutationObserver(() => {
        if (gridEl.className !== themeSig) {
          themeSig = gridEl.className
          builtKey = ''
          if (curInput) buildScene(curInput)
        }
      })
    : null
  if (gridEl && mo) {
    themeSig = gridEl.className
    mo.observe(gridEl, { attributes: true, attributeFilter: ['class', 'style'] })
  }

  // No setPointerCapture: in a window that never takes focus, WebView2 would trap the mouse on that monitor.
  let dragging: { x: number; y: number; yaw: number; pitch: number } | null = null
  const stopDrag = () => {
    if (!dragging) return
    dragging = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', stopDrag)
    window.removeEventListener('pointercancel', stopDrag)
    window.removeEventListener('blur', stopDrag)
  }
  const onMove = (e: PointerEvent) => {
    if (!dragging) return
    if (e.buttons === 0) return stopDrag()
    targetYaw = dragging.yaw - (e.clientX - dragging.x) * 0.007
    targetPitch = Math.max(-1.25, Math.min(1.38, dragging.pitch + (e.clientY - dragging.y) * 0.006))
  }
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    dragging = { x: e.clientX, y: e.clientY, yaw: targetYaw, pitch: targetPitch }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stopDrag)
    window.addEventListener('pointercancel', stopDrag)
    window.addEventListener('blur', stopDrag)
  }
  const zoomBy = (delta: number) => {
    const [lo, hi] = VIEWS[viewOf(curInput)].zoom
    targetDist = Math.max(lo, Math.min(hi, targetDist * (1 + delta)))
  }
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    zoomBy(Math.sign(e.deltaY) * 0.12)
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('wheel', onWheel, { passive: false })

  let w = 0
  let h = 0
  const resize = () => {
    const cw = canvas.clientWidth
    const ch = canvas.clientHeight
    if (cw < 2 || ch < 2) return
    w = cw
    h = ch
    renderer.setSize(cw, ch, false)
    camera.aspect = cw / ch
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  let raf = 0
  let last = 0
  const pins = createPinSync(pinsContainer, onPins)

  const loop = (nowMs: number) => {
    if (disposed) return
    raf = requestAnimationFrame(loop)
    if (document.hidden || w < 2 || h < 2) return
    const dt = last ? Math.min(0.08, (nowMs - last) / 1000) : 0.016
    last = nowMs
    const t = nowMs / 1000

    if (!dragging && !held) targetYaw += dt * VIEWS[viewOf(curInput)].spin
    const k = 1 - Math.exp(-dt * (dragging ? 18 : 11))
    yaw += (targetYaw - yaw) * k
    pitch += (targetPitch - pitch) * k
    dist += (targetDist - dist) * k

    const cp = Math.cos(pitch)
    camera.position.set(Math.sin(yaw) * cp * dist, Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist)
    camera.lookAt(0, 0, 0)

    for (const m of activeMaterials) if (m.uniforms.uTime) m.uniforms.uTime.value = t
    for (const mm of moonMeshes) {
      mm.angle += dt * mm.speed
      mm.group.position.x = Math.cos(mm.angle) * mm.r
      mm.group.position.z = Math.sin(mm.angle) * mm.r
    }
    for (const st of stationSpinners) st.group.rotation.y += dt * st.speed
    if (qtPulsePath && qtPulsePath.samples.length >= 2) {
      const u = (t * (curInput?.inQt ? 0.38 : 0.16)) % 1
      const fIdx = u * (qtPulsePath.samples.length - 1)
      const i0 = Math.floor(fIdx)
      qtPulsePath.ship.position.lerpVectors(qtPulsePath.samples[i0], qtPulsePath.samples[Math.min(qtPulsePath.samples.length - 1, i0 + 1)], fIdx - i0)
      const op = 0.72 + 0.28 * Math.sin(t * 4)
      for (const m of qtPulsePath.mats) m.opacity = op
    }

    renderer.render(scene, camera)
    pins.sync(collectPins(curInput, w, h, moonMeshes, dropAnchors), w)
  }
  raf = requestAnimationFrame(loop)

  return {
    setInput(inp) {
      curInput = inp
      for (const m of activeMaterials) if (m.uniforms.uGrid) m.uniforms.uGrid.value = inp.filters.grid ? 1 : 0
      const routeSig = inp.routeLegs.map((l) => `${l.a}>${l.b}${l.cut ? `@${l.cut.frac}` : ''}`).join(',')
      const key = `${inp.sys}|${inp.focusBodyId ?? ''}|${inp.focusStationId ?? ''}|${inp.filters.oms}|${inp.filters.stations}|${inp.routeDoneIdx}|${routeSig}`
      if (key !== builtKey) {
        builtKey = key
        pins.reset()
        buildScene(inp)
      }
    },
    focusLatLon(lat, lon) {
      held = { lat, lon, body: curInput?.focusBodyId ?? null }
      aimAt(lat, lon)
    },
    resetView() {
      const view = VIEWS[viewOf(curInput)]
      targetDist = view.dist
      targetPitch = view.pitch
    },
    zoomBy,
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      mo?.disconnect()
      stopDrag()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('wheel', onWheel)
      clearWorld()
      stars.geometry.dispose()
      stars.material.dispose()
      renderer.dispose()
    },
  }
}
