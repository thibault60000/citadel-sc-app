// Optional models of the player's own armour, served from /pilot/. They are not part of this repository.
import type { Group, Material, Mesh, Object3D } from 'three'
import type { Mods, Three } from './engine'
import { loadPilotIndex, resolveGun, resolveItem, SLOTS, type PilotGearInput, type SlotKey } from './pilotIndex'

export type { PilotGearInput } from './pilotIndex'

// Indices follow BODY_PARTS.
const NAME_TO_PART: Record<string, number> = {
  head: 0,
  torso: 1,
  armL: 2,
  armR: 3,
  legL: 4,
  legR: 5,
}

const SLOT_TO_PART: Record<SlotKey, number> = {
  helmet: 0,
  torso: 1,
  undersuit: 1,
  backpack: 1,
  arms: 2,
  legs: 4,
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

  const raw = gltf.scene
  const bodyMeshes: { mesh: Mesh; part: number }[] = []

  const addDepthFill = (obj: Object3D) => {
    const list: Mesh[] = []
    obj.traverse((o) => {
      const m = o as Mesh
      if (m.isMesh && !m.userData.fill) list.push(m)
    })
    for (const m of list) {
      const pre = new THREE.Mesh(m.geometry, depthMat)
      pre.userData.fill = true
      pre.renderOrder = 0
      m.add(pre)
    }
  }

  raw.traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh) return
    const name = m.name || m.parent?.name || 'body_torso'
    const partKey = name.replace(/^(body|bones)_/, '')
    const partIdx = NAME_TO_PART[partKey] ?? 1
    tagGeometryPart(THREE, m, partIdx)
    m.material = bodyMat
    m.renderOrder = 1
    m.frustumCulled = false
    bodyMeshes.push({ mesh: m, part: partIdx })
  })
  addDepthFill(raw)

  // The generic body uses the same scale.
  raw.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(raw)
  const center = box.getCenter(new THREE.Vector3())
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1
  raw.position.sub(center)

  const root = new THREE.Group()
  root.add(raw)
  root.scale.setScalar(1 / radius)
  root.updateMatrixWorld(true)

  const pieces: Partial<Record<SlotKey, { mesh: string; obj: Object3D | null }>> = {}
  const guns: Record<string, { item: string; obj: Object3D | null }> = {}
  const missing = new Set<string>()
  let lastKitKey = ''
  let lastGunsKey = ''
  let helmWhere: PilotGearInput['helmet'] = 'on'
  let disposed = false

  const placeHelmet = (now: number) => {
    const hm = pieces.helmet?.obj
    if (!hm) return
    if (helmWhere === 'off') {
      hm.visible = false
      return
    }
    hm.visible = true
    if (helmWhere === 'on') {
      hm.position.set(0, 0, 0)
      hm.rotation.set(0, 0, 0)
    } else {
      // Hangs from the left hip. The model's origin is at the feet, with the helmet about 1.72 m up.
      hm.position.set(0.24, -0.78, 0.04)
      hm.rotation.set(0.15, Math.PI * 0.45, 0.28 + 0.05 * Math.sin(now * 1.6))
    }
  }

  const placeBackpack = () => {
    const bp = pieces.backpack?.obj
    if (!bp) return
    bp.visible = true
    bp.position.set(0, 1.36, -0.21)
    bp.rotation.set(0, 0, 0)
  }

  const placeGun = (slot: string, obj: Object3D) => {
    const hasPack = !!pieces.backpack?.obj?.visible
    const backZ = hasPack ? -0.32 : -0.18
    if (slot === 'wep_sidearm') {
      obj.position.set(-0.21, 0.88, 0.02)
      obj.rotation.set(0.15, 0, -0.08)
      obj.scale.setScalar(0.85)
    } else if (slot.startsWith('utility')) {
      obj.position.set(0.21, 0.94, 0.04)
      obj.rotation.set(0.15, 0.2, 0.1)
      obj.scale.setScalar(0.85)
    } else if (slot === 'wep_stocked_3' || slot === 'wep_stocked_2') {
      const side = slot === 'wep_stocked_2' ? 1 : -1
      obj.position.set(side * (hasPack ? 0.22 : 0.14), 1.3, backZ)
      obj.rotation.set(0.08, side * 0.15, side * 0.18)
      obj.scale.setScalar(0.95)
    } else {
      obj.position.set(0.18, 1.32, backZ)
      obj.rotation.set(0.08, 0.15, 0.2)
      obj.scale.setScalar(0.95)
    }
  }

  const dress = (obj: Object3D, part: number, perVertex: boolean) => {
    obj.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      tagGeometryPart(THREE, m, part, perVertex)
      m.material = bodyMat
      m.renderOrder = 2
      m.frustumCulled = false
    })
    addDepthFill(obj)
  }

  const loadPiece = async (slot: SlotKey, key: string) => {
    if (missing.has(`item:${key}`)) return
    try {
      const res = await loader.loadAsync(`/pilot/items/${key}.glb`)
      if (disposed || pieces[slot]?.mesh !== key) return
      dress(res.scene, SLOT_TO_PART[slot], slot === 'arms' || slot === 'legs' || slot === 'undersuit')
      const prev = pieces[slot]?.obj
      if (prev) raw.remove(prev)
      pieces[slot] = { mesh: key, obj: res.scene }
      raw.add(res.scene)
      if (slot === 'helmet') placeHelmet(0)
      if (slot === 'backpack') {
        placeBackpack()
        for (const [gSlot, g] of Object.entries(guns)) if (g.obj) placeGun(gSlot, g.obj)
      }
      onReady()
    } catch {
      missing.add(`item:${key}`)
    }
  }

  const loadGun = async (slot: string, cls: string) => {
    const file = resolveGun(index, cls)
    if (!file || missing.has(`gun:${file}`)) return
    try {
      const res = await loader.loadAsync(`/pilot/guns/${file}.glb`)
      if (disposed || guns[slot]?.item !== cls) return
      dress(res.scene, 1, false)
      const prev = guns[slot]?.obj
      if (prev) raw.remove(prev)
      guns[slot] = { item: cls, obj: res.scene }
      placeGun(slot, res.scene)
      raw.add(res.scene)
      onReady()
    } catch {
      missing.add(`gun:${file}`)
    }
  }

  function update(gear: PilotGearInput | null | undefined, wounds: number[], now: number) {
    helmWhere = gear?.helmet ?? 'on'
    const want: Partial<Record<SlotKey, string | null>> = {
      undersuit: resolveItem(index!, 'undersuit', gear?.armor.undersuit ?? null),
      torso: resolveItem(index!, 'torso', gear?.armor.torso ?? null),
      arms: resolveItem(index!, 'arms', gear?.armor.arms ?? null),
      legs: resolveItem(index!, 'legs', gear?.armor.legs ?? null),
      helmet: helmWhere === 'off' ? null : resolveItem(index!, 'helmet', gear?.armor.helmet ?? null),
      backpack: resolveItem(index!, 'backpack', gear?.armor.backpack ?? null),
    }

    const kitKey = JSON.stringify([want, helmWhere])
    if (kitKey !== lastKitKey) {
      lastKitKey = kitKey
      for (const slot of SLOTS) {
        const target = want[slot] ?? null
        const cur = pieces[slot]
        if (cur?.mesh === target) continue
        if (!target) {
          if (cur?.obj) raw.remove(cur.obj)
          delete pieces[slot]
        } else {
          pieces[slot] = { mesh: target, obj: cur?.obj ?? null }
          void loadPiece(slot, target)
        }
      }
    }

    placeHelmet(now)
    placeBackpack()

    // The body hides under the suit, except where it is injured.
    const hasUnder = !!pieces.undersuit?.obj
    const hasHelm = !!pieces.helmet?.obj && helmWhere === 'on'
    for (const bm of bodyMeshes) {
      const injured = (wounds[bm.part] ?? 0) > 0.05
      if (bm.part === 0) bm.mesh.visible = !hasHelm || injured
      else bm.mesh.visible = !hasUnder || injured
    }

    const wantGuns: Record<string, string> = {}
    for (const w of gear?.weapons ?? []) {
      if (w.cls) wantGuns[w.slot] = w.cls
    }
    const gKey = JSON.stringify(wantGuns)
    if (gKey !== lastGunsKey) {
      lastGunsKey = gKey
      for (const [slot, cur] of Object.entries(guns)) {
        if (wantGuns[slot] !== cur.item) {
          if (cur.obj) raw.remove(cur.obj)
          delete guns[slot]
        }
      }
      for (const [slot, cls] of Object.entries(wantGuns)) {
        if (guns[slot]?.item === cls) continue
        guns[slot] = { item: cls, obj: null }
        void loadGun(slot, cls)
      }
    }
  }

  update(null, [0, 0, 0, 0, 0, 0], 0)

  return {
    root,
    update,
    dispose() {
      disposed = true
      draco.dispose()
      root.traverse((o) => {
        const m = o as Mesh
        if (m.isMesh && !m.userData.fill) m.geometry?.dispose()
      })
    },
  }
}
