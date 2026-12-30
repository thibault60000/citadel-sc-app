// three.js is passed in, so this module stays out of the first load.
type Three = typeof import('three')
type Object3D = import('three').Object3D
type Mesh = import('three').Mesh
type Vector3 = import('three').Vector3
type BufferGeometry = import('three').BufferGeometry

// Same as EdgesGeometry, keyed by a Map: a plain object hits the engine's key limit on the biggest models.
function creases(THREE: Three, geo: BufferGeometry, angle: number) {
  const pos = geo.attributes.position
  const index = geo.index
  const count = index ? index.count : pos.count
  const at = (i: number) => (index ? index.getX(i) : i)
  const key = (v: number) => `${Math.round(pos.getX(v) * 1e4)},${Math.round(pos.getY(v) * 1e4)},${Math.round(pos.getZ(v) * 1e4)}`
  const cos = Math.cos(THREE.MathUtils.degToRad(angle))
  const tri = new THREE.Triangle()
  const normal = new THREE.Vector3()
  const open = new Map<string, { a: number; b: number; x: number; y: number; z: number }>()
  const out: number[] = []
  const push = (a: number, b: number) => out.push(pos.getX(a), pos.getY(a), pos.getZ(a), pos.getX(b), pos.getY(b), pos.getZ(b))
  for (let i = 0; i + 2 < count; i += 3) {
    const v = [at(i), at(i + 1), at(i + 2)]
    const k = v.map(key)
    // A degenerate triangle has no direction.
    if (k[0] === k[1] || k[1] === k[2] || k[2] === k[0]) continue
    tri.setFromAttributeAndIndices(pos, v[0], v[1], v[2]).getNormal(normal)
    for (let e = 0; e < 3; e += 1) {
      const n = (e + 1) % 3
      // The neighbouring triangle runs the same edge the other way.
      const back = `${k[n]}_${k[e]}`
      const other = open.get(back)
      if (other) {
        if (normal.x * other.x + normal.y * other.y + normal.z * other.z <= cos) push(other.a, other.b)
        open.delete(back)
      } else open.set(`${k[e]}_${k[n]}`, { a: v[e], b: v[n], x: normal.x, y: normal.y, z: normal.z })
    }
  }
  // Edges of a single triangle outline an open part.
  for (const o of open.values()) push(o.a, o.b)
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
}

const creased = new WeakMap<object, BufferGeometry>()
export function creasesOf(THREE: Three, geo: BufferGeometry) {
  const found = creased.get(geo) ?? creases(THREE, geo, 30)
  creased.set(geo, found)
  return found
}

const materialName = (o: Mesh) => {
  const m = Array.isArray(o.material) ? o.material[0] : o.material
  return m?.name ?? ''
}

// The game's models name their glass. Others only have a see-through or black material, and decals are see-through too.
export function glassTest(meshes: Mesh[]) {
  const named = meshes.some((o) => /glass|canopy|window/i.test(materialName(o)))
  return (o: Mesh) => {
    if (named) return /glass|canopy|window/i.test(materialName(o))
    const m = (Array.isArray(o.material) ? o.material[0] : o.material) as import('three').MeshStandardMaterial
    return (m?.opacity ?? 1) < 0.95 || m?.color?.getHex() === 0
  }
}

// About 20,000 vertices per mesh at most.
const MAX_SAMPLES = 20_000

// The length is the horizontal axis where the vertices spread most: a bounding box would take deployed wings for it.
// The nose is on the cockpit's side, else away from the thrusters, else on the glass's side.
export function orient(THREE: Three, model: Object3D) {
  const meshes: Mesh[] = []
  model.traverse((o) => void ((o as Mesh).isMesh && meshes.push(o as Mesh)))
  const v = new THREE.Vector3()

  const recentre = () => {
    model.updateMatrixWorld(true)
    model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()))
    model.updateMatrixWorld(true)
  }
  const sample = (cb: (p: Vector3, o: Mesh) => void) => {
    for (const o of meshes) {
      const p = o.geometry.attributes.position
      const stride = Math.max(1, Math.floor(p.count / MAX_SAMPLES))
      for (let i = 0; i < p.count; i += stride) cb(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld), o)
    }
  }
  const spreadsMostAlongZ = () => {
    let n = 0
    let mx = 0
    let mz = 0
    let xx = 0
    let zz = 0
    sample((p) => {
      n += 1
      mx += p.x
      mz += p.z
      xx += p.x * p.x
      zz += p.z * p.z
    })
    return n > 0 && zz / n - (mz / n) ** 2 > xx / n - (mx / n) ** 2
  }
  const sideOf = (name: RegExp) => {
    let n = 0
    let sum = 0
    sample((p, o) => {
      if (!name.test(materialName(o))) return
      n += 1
      sum += p.x
    })
    return n ? sum / n : null
  }

  recentre()
  if (spreadsMostAlongZ()) {
    model.rotation.y += Math.PI / 2
    recentre()
  }
  const cockpit = sideOf(/cockpit|canopy/i)
  const thrust = cockpit === null ? sideOf(/thruster|engine|nozzle/i) : null
  const noseX = cockpit ?? (thrust !== null ? -thrust : sideOf(/glass|window/i))
  if (noseX !== null && noseX > 0) {
    model.rotation.y += Math.PI
    recentre()
  }
  return new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
}
