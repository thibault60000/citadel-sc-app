// Models are centred, nose along -x, up +y, and fitted in a sphere of radius 1.
import type { BufferGeometry, Group, Mesh, Object3D, SkinnedMesh } from 'three'
import { BODY_PARTS, type BodyPart } from '../../../lib/party'
import { loadThree, type Mods, type Three } from './engine'

function fit(THREE: Three, o: Object3D) {
  o.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(o)
  const r = box.getBoundingSphere(new THREE.Sphere()).radius || 1
  const c = box.getCenter(new THREE.Vector3())
  const g = new THREE.Group()
  o.position.sub(c)
  g.add(o)
  g.scale.setScalar(1 / r)
  g.updateMatrixWorld(true)
  return g
}

// The last few models, shared by every hologram of the window.
const decoded = new Map<string, Promise<Group | null>>()

async function parse({ THREE, GLTFLoader, DRACOLoader, toCreasedNormals }: Mods, bytes: ArrayBuffer): Promise<Group> {
  const draco = new DRACOLoader()
  const loader = new GLTFLoader().setDRACOLoader(draco)
  try {
    const gltf = await loader.parseAsync(bytes, '')
    const model = gltf.scene
    // The bundled models have no normals, which halves their size.
    model.traverse((o) => {
      const m = o as Mesh
      if (m.isMesh && !m.geometry.attributes.normal) m.geometry = toCreasedNormals(m.geometry, Math.PI / 6)
    })
    // Every ship file has its nose along -z. Guessing it from the shape got some hulls sideways.
    model.rotation.y = Math.PI / 2
    return fit(THREE, model)
  } finally {
    draco.dispose()
  }
}

// Null when the model cannot be loaded.
export type LoadShip = (cls: string | null, path: string | null) => Promise<ArrayBuffer | null>
export function shipModel(load: LoadShip, cls: string | null, path: string | null): Promise<Group | null> {
  const key = `${cls ?? ''}|${path ?? ''}`
  let p = decoded.get(key)
  if (!p) {
    p = (async () => {
      const mods = await loadThree()
      const bytes = await load(cls, path)
      return bytes ? parse(mods, bytes) : null
    })().catch(() => null)
    p.then((m) => m || decoded.delete(key))
    decoded.set(key, p)
    for (const k of [...decoded.keys()].slice(0, -3)) decoded.delete(k)
  }
  return p
}

// The body model is CC0. Its bones only tell which part each vertex belongs to.
let body: Promise<Group | null> | null = null
export function bodyModel(url: string): Promise<Group | null> {
  body ??= (async () => {
    const { THREE, GLTFLoader } = await loadThree()
    const r = await fetch(url)
    if (!r.ok) return null
    const gltf = await new GLTFLoader().parseAsync(await r.arrayBuffer(), '')
    const g = new THREE.Group()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      const geo = m.geometry.clone()
      const { skinIndex, skinWeight } = geo.attributes
      const bones = (m as SkinnedMesh).skeleton?.bones.map((b) => BODY_PARTS.indexOf(partOfBone(b.name)))
      setParts(THREE, geo, (i) => {
        const shares = [0, 0, 0, 0, 0, 0]
        if (bones && skinIndex && skinWeight) for (let k = 0; k < 4; k++) shares[bones[skinIndex.getComponent(i, k)]] += skinWeight.getComponent(i, k)
        return shares
      })
      geo.deleteAttribute('skinIndex')
      geo.deleteAttribute('skinWeight')
      if (!geo.attributes.normal) geo.computeVertexNormals()
      const plain = new THREE.Mesh(geo)
      plain.applyMatrix4(m.matrixWorld)
      g.add(plain)
    })
    return g.children.length ? fit(THREE, g) : null
  })().catch(() => null)
  return body
}

// How much each vertex belongs to each part of the body.
function setParts(THREE: Three, geo: BufferGeometry, shares: (i: number) => number[]) {
  const n = geo.attributes.position.count
  const a = new Float32Array(n * 3)
  const b = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const s = shares(i)
    a.set(s.slice(0, 3), i * 3)
    b.set(s.slice(3), i * 3)
  }
  geo.setAttribute('aPartA', new THREE.BufferAttribute(a, 3))
  geo.setAttribute('aPartB', new THREE.BufferAttribute(b, 3))
}

// Names look like "upper_arm.L". The loader drops the dot.
export function partOfBone(name: string): BodyPart {
  const left = /\.?L$/.test(name)
  if (/^(upper_arm|forearm|hand|f_|thumb)/.test(name)) return left ? 'leftArm' : 'rightArm'
  if (/^(thigh|shin|foot|toe|heel)/.test(name)) return left ? 'leftLeg' : 'rightLeg'
  return /^spine\.?00[45]$/.test(name) ? 'head' : 'torso'
}
