// Browsers limit the number of WebGL contexts, so every hologram of a window is drawn in turn with a single one, then
// copied to its own canvas.
import type { Camera, Scene, Texture, WebGLRenderer } from 'three'

export type Three = typeof import('three')
const importThree = () =>
  Promise.all([
    import('three'),
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/loaders/DRACOLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
    import('three/addons/utils/BufferGeometryUtils.js'),
    import('three/addons/environments/RoomEnvironment.js'),
  ]).then(([THREE, { GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }, { toCreasedNormals }, { RoomEnvironment }]) => ({
    THREE,
    GLTFLoader,
    DRACOLoader,
    MeshoptDecoder,
    toCreasedNormals,
    RoomEnvironment,
  }))
export type Mods = Awaited<ReturnType<typeof importThree>>
let mods: Promise<Mods> | null = null
export const loadThree = () => {
  mods ??= importThree()
  mods.catch(() => (mods = null))
  return mods
}

export interface View {
  // The widget's own 2D canvas.
  canvas: HTMLCanvasElement
  scene: Scene
  camera: Camera
  frame(aspect: number): void
  // Returns true while something still moves.
  tick(dt: number, now: number): boolean
  dirty: boolean
}

const FPS = 45
// At least 1.25, so edges stay sharp on low density screens.
const density = () => Math.min(2, Math.max(1.25, window.devicePixelRatio || 1))

class Stage {
  renderer: WebGLRenderer
  views = new Map<View, { ctx: CanvasRenderingContext2D | null }>()
  frame = 0
  last = 0
  size = { w: 0, h: 0 }
  env: Texture

  constructor({ THREE, RoomEnvironment }: Mods) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(1)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.setScissorTest(true)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.wake()
    })
  }

  add(v: View) {
    this.views.set(v, { ctx: v.canvas.getContext('2d') })
    v.dirty = true
    this.wake()
  }

  remove(v: View) {
    this.views.delete(v)
  }

  wake() {
    if (!this.frame) this.frame = requestAnimationFrame(this.loop)
  }

  loop = (now: number) => {
    this.frame = 0
    if (document.hidden) {
      this.last = 0
      return
    }
    if (this.last && now - this.last < 1000 / FPS - 2) return this.wake()
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016
    this.last = now
    let moving = false
    for (const [v, s] of this.views) {
      const visible = v.canvas.isConnected && v.canvas.clientWidth > 1 && v.canvas.clientHeight > 1
      const still = !v.tick(dt, now / 1000)
      moving ||= !still
      if ((still && !v.dirty) || !visible || !s.ctx) continue
      v.dirty = false
      this.draw(v, s.ctx)
    }
    if (moving) this.wake()
    // Idle until the next wake().
    else this.last = 0
  }

  draw(v: View, ctx: CanvasRenderingContext2D) {
    const k = density()
    const w = Math.round(v.canvas.clientWidth * k)
    const h = Math.round(v.canvas.clientHeight * k)
    if (w < 2 || h < 2) return
    // The context only grows, to the size of the largest hologram.
    if (w > this.size.w || h > this.size.h) {
      this.size = { w: Math.max(w, this.size.w), h: Math.max(h, this.size.h) }
      this.renderer.setSize(this.size.w, this.size.h, false)
    }
    this.renderer.setViewport(0, 0, w, h)
    this.renderer.setScissor(0, 0, w, h)
    v.frame(w / h)
    this.renderer.render(v.scene, v.camera)
    if (v.canvas.width !== w || v.canvas.height !== h) {
      v.canvas.width = w
      v.canvas.height = h
    }
    ctx.clearRect(0, 0, w, h)
    // WebGL draws from the bottom left corner.
    ctx.drawImage(this.renderer.domElement, 0, this.size.h - h, w, h, 0, 0, w, h)
  }
}

let stage: Promise<Stage | null> | null = null
// Null where WebGL is unavailable.
export function getStage(): Promise<Stage | null> {
  stage ??= loadThree()
    .then((mods) => new Stage(mods))
    .catch(() => null)
  return stage
}
export type { Stage }
