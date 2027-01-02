// three.js is passed in, so this module stays out of the first load.
type Three = typeof import('three')
type Mesh = import('three').Mesh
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
