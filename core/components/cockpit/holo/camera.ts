import type { BufferGeometry, Group, Mesh, PerspectiveCamera } from 'three'
import type { Three } from './engine'

// Share of the frame left empty on each side.
const MARGIN = 0.05

// Sampled points of the shape, as x, y, z triples.
export function silhouette(THREE: Three, shape: Group, bubble: Mesh | null): number[] {
  const out: number[] = []
  const v = new THREE.Vector3()
  const meshes: Mesh[] = []
  shape.traverse((o) => void ((o as Mesh).isMesh && meshes.push(o as Mesh)))
  const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
  const step = Math.max(1, Math.floor(total / 3000))
  for (const m of meshes) {
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i += step) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
      out.push(v.x, v.y, v.z)
    }
  }
  if (bubble) {
    const p = (bubble.geometry as BufferGeometry).attributes.position
    const step = Math.max(1, Math.floor(p.count / 100))
    for (let i = 0; i < p.count; i += step) {
      v.fromBufferAttribute(p, i).applyMatrix4(bubble.matrixWorld)
      out.push(v.x, v.y, v.z)
    }
  }
  return out
}

// Frames the points for every given turn, so the camera keeps its distance while the shape spins.
export function aim(THREE: Three, camera: PerspectiveCamera, pts: number[], lift: number, turns: number[], aspect: number) {
  const cl = Math.cos(lift)
  const sl = Math.sin(lift)
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * (1 - 2 * MARGIN)
  const th = tv * aspect
  const seen: number[] = []
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const t of turns) {
    const c = Math.cos(t)
    const s = Math.sin(t)
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i] * c + pts[i + 2] * s
      const z = -pts[i] * s + pts[i + 2] * c
      const vy = pts[i + 1] * cl - z * sl
      const vz = pts[i + 1] * sl + z * cl
      seen.push(x, vy, vz)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, vy)
      y1 = Math.max(y1, vy)
    }
  }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  let d = 0.5
  for (let i = 0; i < seen.length; i += 3) d = Math.max(d, seen[i + 2] + Math.max(Math.abs(seen[i] - cx) / th, Math.abs(seen[i + 1] - cy) / tv))
  const target = new THREE.Vector3(cx, cy * cl, -cy * sl)
  camera.aspect = aspect
  camera.position.set(target.x, target.y + sl * d, target.z + cl * d)
  camera.lookAt(target)
  camera.near = Math.max(0.01, d - 6)
  camera.far = d + 12
  camera.updateProjectionMatrix()
  return { target, dist: d, lift }
}
