// Optional models of the player's own armour, served from /pilot/. They are not part of this repository.
import type { Group, Material, Mesh, Object3D } from 'three'
import type { Mods, Three } from './engine'
import { defaultFit, fitGear, HANDS, hookOf, loadPilotIndex, type Fitted, type PieceKind, type PilotGearInput, type Placement } from './pilotIndex'

export type { PilotGearInput } from './pilotIndex'

// Indices follow BODY_PARTS.
const NAME_TO_PART: Record<string, number> = { head: 0, torso: 1, armL: 2, armR: 3, legL: 4, legR: 5 }

// What a piece covers. Carried items have no body part: a wound never lights them.
const COVERS: Record<PieceKind, { part: number; split: boolean }> = {
  helmet: { part: 0, split: false },
  hat: { part: 0, split: false },
  hair: { part: 0, split: false },
  torso: { part: 1, split: false },
  undersuit: { part: 1, split: true },
  shirt: { part: 1, split: true },
  jacket: { part: 1, split: true },
  arms: { part: 2, split: true },
  gloves: { part: 2, split: true },
  legs: { part: 4, split: true },
  pants: { part: 4, split: true },
  shoes: { part: 4, split: true },
  backpack: { part: -1, split: false },
  gun: { part: -1, split: false },
  part: { part: -1, split: false },
}

// Splits a piece worn on both sides, and an undersuit into its limbs. In metres, feet at the origin.
function partAt(part: number, x: number, y: number): number {
  if (part === 2) return x >= 0 ? 2 : 3
  if (part === 4) return x >= 0 ? 4 : 5
  if (part !== 1) return part
  if (y < 0.94) return x >= 0 ? 4 : 5
  if (Math.abs(x) >= 0.215) return x >= 0 ? 2 : 3
  return part
}

function tagGeometryPart(THREE: Three, mesh: Mesh, partIdx: number, perVertex = false) {
  const geo = mesh.geometry
  if (geo.attributes.aPartA && geo.attributes.aPartB) return
  const pos = geo.attributes.position
  const n = pos.count
  const a = new Float32Array(n * 3)
  const b = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const idx = perVertex ? partAt(partIdx, pos.getX(i), pos.getY(i)) : partIdx
    if (idx >= 0 && idx < 3) a[i * 3 + idx] = 1
    else if (idx >= 3 && idx < 6) b[i * 3 + (idx - 3)] = 1
  }
  geo.setAttribute('aPartA', new THREE.BufferAttribute(a, 3))
  geo.setAttribute('aPartB', new THREE.BufferAttribute(b, 3))
}

export interface ModularPilot {
  root: Group
  update(gear: PilotGearInput | null | undefined, wounds: number[], now: number): void
  dispose(): void
}

// Used when the suit names no hook: the left hip.
const HIP: [number, number, number] = [0.2, 0.96, 0.02]
const HOOK_GAP = 0.13

export async function loadModularPilot(mods: Mods, bodyMat: Material, depthMat: Material, onReady: () => void): Promise<ModularPilot | null> {
  const index = await loadPilotIndex()
  if (!index) return null

  const { THREE, GLTFLoader, DRACOLoader, MeshoptDecoder } = mods
  const draco = new DRACOLoader()
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)

  const gltf = await loader.loadAsync('/pilot/pilot.glb').catch(() => null)
  if (!gltf) {
    draco.dispose()
    return null
  }

  const meshesOf = (obj: Object3D) => {
    const list: Mesh[] = []
    obj.traverse((o) => void ((o as Mesh).isMesh && !o.userData.fill && list.push(o as Mesh)))
    return list
  }

  const dress = (m: Mesh, order: number) => {
    m.material = bodyMat
    m.renderOrder = order
    m.frustumCulled = false
    const pre = new THREE.Mesh(m.geometry, depthMat)
    pre.userData.fill = true
    pre.renderOrder = 0
    m.add(pre)
  }

  const raw = gltf.scene
  const bodyMeshes = meshesOf(raw).map((mesh) => {
    const name = (mesh.name || mesh.parent?.name || '').replace(/^body_/, '')
    const part = NAME_TO_PART[name] ?? 1
    tagGeometryPart(THREE, mesh, part)
    dress(mesh, 1)
    return { mesh, part }
  })

  // The generic body uses the same scale.
  raw.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(raw)
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1
  raw.position.sub(box.getCenter(new THREE.Vector3()))

  const outfit = new THREE.Group()
  raw.add(outfit)
  const root = new THREE.Group()
  root.add(raw)
  root.scale.setScalar(1 / radius)
  root.updateMatrixWorld(true)

  // One load per model. The copies worn on the body share its geometry.
  const models = new Map<string, Promise<Object3D | null>>()
  const loaded: Object3D[] = []
  let disposed = false
  const load = (name: string, kind: PieceKind) => {
    let p = models.get(name)
    if (!p) {
      p = loader
        .loadAsync(`/pilot/${index.models[name].d}/${name}.glb`)
        .then((res) => {
          for (const m of meshesOf(res.scene)) {
            tagGeometryPart(THREE, m, COVERS[kind].part, COVERS[kind].split)
            dress(m, 2)
          }
          loaded.push(res.scene)
          if (disposed) free()
          return res.scene
        })
        .catch(() => null)
      models.set(name, p)
    }
    return p
  }
  const free = () => {
    for (const o of [root, ...loaded]) for (const m of meshesOf(o)) m.geometry?.dispose()
  }

  const ONE = new THREE.Vector3(1, 1, 1)
  const matrix = (p: readonly (number | string | undefined)[]) => {
    const [x, y, z, a, b, c, d] = p as Placement
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(a, b, c, d), ONE)
  }
  const place = (obj: Object3D, at: NonNullable<Fitted['at']>) => {
    const m = new THREE.Matrix4()
    for (const { socket, offset } of at) {
      m.multiply(matrix(socket))
      if (offset) m.multiply(matrix(offset).invert())
    }
    m.decompose(obj.position, obj.quaternion, obj.scale)
  }

  const hang = (helmet: Object3D, fit: Fitted[], inHand: boolean) => {
    const [x, y, z] = inHand ? HANDS.weapon_attach_hand_left : (hookOf(index, fit) ?? HIP)
    const c = new THREE.Box3().setFromObject(helmet).getCenter(new THREE.Vector3())
    helmet.position.set(x + Math.sign(x || 1) * HOOK_GAP - c.x, y - c.y, z - c.z)
  }

  let fitKey = ''
  let wornNow: Fitted[] = []
  let helmetOn = false

  const dressUp = async (fit: Fitted[], helmet: PilotGearInput['helmet'], key: string) => {
    const objs = await Promise.all(fit.map((f) => load(f.model, f.kind)))
    // The gear changed again meanwhile.
    if (disposed || key !== fitKey) return
    outfit.clear()
    wornNow = fit.filter((_, i) => objs[i])
    helmetOn = helmet === 'on' && wornNow.some((f) => f.kind === 'helmet')
    fit.forEach((f, i) => {
      const obj = objs[i]?.clone()
      if (!obj) return
      if (f.at) place(obj, f.at)
      else if (f.kind === 'helmet' && helmet !== 'on') hang(obj, fit, helmet === 'hand')
      outfit.add(obj)
    })
    onReady()
  }

  function update(gear: PilotGearInput | null | undefined, wounds: number[]) {
    const helmet = gear?.helmet ?? 'on'
    const key = JSON.stringify(gear ?? null)
    if (key !== fitKey) {
      fitKey = key
      const fit = gear ? fitGear(index!, gear) : defaultFit(index!)
      void dressUp(
        fit.filter((f) => f.kind !== 'helmet' || helmet !== 'off'),
        helmet,
        key,
      )
    }
    // The body hides under the suit, except where it is injured.
    const suited = wornNow.some((f) => f.kind === 'undersuit')
    for (const { mesh, part } of bodyMeshes) mesh.visible = (wounds[part] ?? 0) > 0.05 || !(part === 0 ? helmetOn : suited)
  }

  update(null, [0, 0, 0, 0, 0, 0])

  return {
    root,
    update,
    dispose() {
      disposed = true
      draco.dispose()
      free()
    },
  }
}
