import type { Three } from '../holo/engine'

export function starfield(THREE: Three, color: string) {
  const starCount = 900
  const starPos = new Float32Array(starCount * 3)
  // Fixed seed: the sky is the same every time.
  let seed = 1337
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 0xffffffff
  for (let i = 0; i < starCount; i++) {
    const th = rnd() * Math.PI * 2
    const ph = Math.acos(2 * rnd() - 1)
    const r = 125 + rnd() * 70
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th)
    starPos[i * 3 + 1] = r * Math.cos(ph)
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
  const starMat = new THREE.PointsMaterial({ color: new THREE.Color(color), size: 0.72, transparent: true, opacity: 0.58, sizeAttenuation: true })
  return new THREE.Points(starGeo, starMat)
}
