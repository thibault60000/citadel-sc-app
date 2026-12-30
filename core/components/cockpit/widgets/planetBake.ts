// Planets are baked once to a texture. Computing the noise per pixel is too slow next to the game.
import type { DataTexture } from 'three'
import type { BiomeStyle, CelestialBody } from '../../../lib/mapdata'
import type { Three } from '../holo/engine'

interface BakedPlanet {
  albedo: DataTexture
  bump: DataTexture
}

const CACHE = new Map<string, BakedPlanet>()

function hashSeed(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997
  return (h / 997) * 14.0
}

function parseHex(hex: string): [number, number, number] {
  const s = hex.replace('#', '')
  const n = parseInt(s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

// Integer hash, much faster than the usual Math.sin one.
function h3(ix: number, iy: number, iz: number): number {
  let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647)) | 0
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function vn(x: number, y: number, z: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  let fx = x - ix
  let fy = y - iy
  let fz = z - iz
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  fz = fz * fz * (3 - 2 * fz)
  const n000 = h3(ix, iy, iz)
  const n100 = h3(ix + 1, iy, iz)
  const n010 = h3(ix, iy + 1, iz)
  const n110 = h3(ix + 1, iy + 1, iz)
  const n001 = h3(ix, iy, iz + 1)
  const n101 = h3(ix + 1, iy, iz + 1)
  const n011 = h3(ix, iy + 1, iz + 1)
  const n111 = h3(ix + 1, iy + 1, iz + 1)
  const x00 = n000 + (n100 - n000) * fx
  const x10 = n010 + (n110 - n010) * fx
  const x01 = n001 + (n101 - n001) * fx
  const x11 = n011 + (n111 - n011) * fx
  const y0 = x00 + (x10 - x00) * fy
  const y1 = x01 + (x11 - x01) * fy
  return y0 + (y1 - y0) * fz
}

function fbm(x: number, y: number, z: number): number {
  return (
    0.52 * vn(x, y, z) +
    0.28 * vn(x * 2.1 + 3.1, y * 2.1 + 7.4, z * 2.1 + 5.2) +
    0.14 * vn(x * 4.3 + 6.2, y * 4.3 + 2.8, z * 4.3 + 9.1) +
    0.06 * vn(x * 8.7 + 1.7, y * 8.7 + 4.3, z * 8.7 + 2.9)
  )
}

function ridged(x: number, y: number, z: number): number {
  const r1 = 1 - Math.abs(vn(x, y, z) * 2 - 1)
  const r2 = 1 - Math.abs(vn(x * 2.3 + 4.1, y * 2.3 + 1.9, z * 2.3 + 6.7) * 2 - 1)
  return r1 * r1 * 0.65 + r2 * r2 * 0.35
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const mix3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

function sampleBiome(
  biome: BiomeStyle,
  c1: [number, number, number],
  c2: [number, number, number],
  px: number,
  py: number,
  pz: number,
  seed: number,
): { rgb: [number, number, number]; elev: number; spec: number; glow: number } {
  const qx = px + seed
  const qy = py + seed * 0.7
  const qz = pz - seed * 0.5
  const latAbs = Math.abs(py)

  if (biome === 'gas') {
    const w = fbm(qx * 2.8, qy * 2.8, qz * 2.8)
    const swirl = fbm(qx * 3.5 + w * 0.65, qy * 3.5 + w * 0.3, qz * 3.5 - w * 0.5)
    const b1 = 0.5 + 0.5 * Math.sin(py * 15 + swirl * 2.7)
    const b2 = 0.5 + 0.5 * Math.sin(py * 34 - swirl * 1.9)
    const ivory = mix3(c1, [0.9, 0.84, 0.8], 0.48)
    const deep: [number, number, number] = [c2[0] * 0.68, c2[1] * 0.68, c2[2] * 0.68]
    let rgb = mix3(deep, mix3(c2, c1, 0.58), smooth(0.15, 0.68, b1))
    rgb = mix3(rgb, ivory, smooth(0.56, 0.94, b1) * 0.56 + b2 * 0.14)
    return { rgb, elev: 0, spec: 0, glow: 0 }
  }

  if (biome === 'city') {
    const d = fbm(qx * 5.0, qy * 5.0, qz * 5.0)
    const gx = Math.abs(((((px * 26) % 1) + 1) % 1) - 0.5) > 0.1 ? 1 : 0
    const gz = Math.abs(((((pz * 26) % 1) + 1) % 1) - 0.5) > 0.1 ? 1 : 0
    const blk = gx * gz
    const rgb = mix3([c2[0] * 0.72, c2[1] * 0.72, c2[2] * 0.72], [c1[0] * 0.9, c1[1] * 0.9, c1[2] * 0.9], d * 0.65 + blk * 0.35)
    const glow = smooth(0.52, 0.76, fbm(qx * 14, qy * 14, qz * 14))
    return { rgb, elev: 0.15 * vn(qx * 14, qy * 14, qz * 14), spec: 0.32 * blk, glow }
  }

  const wx = fbm(qx * 2.2, qy * 2.2, qz * 2.2) - 0.5
  const wy = fbm(qx * 2.2 + 5.2, qy * 2.2 + 1.3, qz * 2.2 + 2.8) - 0.5
  const wz = fbm(qx * 2.2 + 1.9, qy * 2.2 + 6.7, qz * 2.2 + 4.1) - 0.5
  const cont = fbm(qx * 3.1 + wx * 0.65, qy * 3.1 + wy * 0.65, qz * 3.1 + wz * 0.65)
  const mtn = ridged(qx * 7.0 + wx * 0.45, qy * 7.0 + wy * 0.45, qz * 7.0 + wz * 0.45)

  if (biome === 'forest' || biome === 'ocean') {
    const seaLvl = biome === 'ocean' ? 0.5 : 0.45
    const moist = fbm(qx * 3.8 + 9.2, qy * 3.8 + 4.1, qz * 3.8 - 3.5)
    const isLand = smooth(seaLvl - 0.012, seaLvl + 0.014, cont)
    const water = mix3([0.07, 0.19, 0.28], [0.14, 0.33, 0.42], smooth(seaLvl - 0.16, seaLvl, cont))
    const arid = (1 - moist) * (1 - latAbs * 0.82)
    let veg = mix3([0.14, 0.29, 0.16], [0.34, 0.45, 0.22], smooth(0.32, 0.68, moist))
    veg = mix3(veg, [0.24, 0.35, 0.22], smooth(0.68, 0.85, moist) * smooth(seaLvl + 0.12, seaLvl + 0.02, cont) * 0.7)
    const dry = mix3([0.56, 0.5, 0.29], [0.7, 0.54, 0.3], smooth(0.48, 0.74, arid))
    let land = mix3(veg, dry, smooth(0.42, 0.62, arid))
    land = mix3(land, [0.66, 0.6, 0.44], smooth(seaLvl + 0.042, seaLvl + 0.008, cont) * 0.74)
    const alt = clamp((cont - seaLvl) * 1.6 + mtn * 0.65, 0, 1)
    land = mix3(land, [0.4, 0.37, 0.33], smooth(0.54, 0.74, alt))
    land = mix3(land, [0.8, 0.84, 0.86], smooth(0.74, 0.9, alt))
    const micro = 0.9 + 0.2 * vn(qx * 22, qy * 22, qz * 22)
    let rgb = mix3(water, [land[0] * micro, land[1] * micro, land[2] * micro], isLand)
    const polar = smooth(0.78, 0.9, latAbs + (cont - 0.5) * 0.12)
    rgb = mix3(rgb, [0.66, 0.75, 0.8], polar)
    const elev = (Math.max(0, cont - seaLvl) / (1 - seaLvl)) * (0.35 + 0.85 * mtn)
    return { rgb, elev, spec: (1 - isLand) * (1 - polar) * 0.6, glow: 0 }
  }

  if (biome === 'snow') {
    const isLand = smooth(0.37, 0.41, cont)
    const moist = fbm(qx * 4.5 + 4.2, qy * 4.5 - 2.1, qz * 4.5 + 7.3)
    const water = mix3([0.07, 0.17, 0.26], [0.13, 0.29, 0.4], smooth(0.24, 0.39, cont))
    let land = mix3([0.14, 0.28, 0.21], [0.46, 0.39, 0.27], smooth(0.38, 0.68, moist))
    const snowMask = clamp(smooth(0.52, 0.76, cont + mtn * 0.28) + smooth(0.48, 0.78, latAbs) * 0.72, 0, 1)
    land = mix3(land, [0.76, 0.82, 0.87], snowMask * 0.88)
    land = mix3(land, [0.29, 0.34, 0.39], smooth(0.68, 0.88, mtn) * 0.74)
    const rgb = mix3(water, land, isLand)
    const elev = (Math.max(0, cont - 0.39) / 0.61) * (0.35 + 0.85 * mtn)
    return { rgb, elev, spec: (1 - isLand) * 0.55, glow: 0 }
  }

  if (biome === 'ice') {
    const crev = mix3([c2[0] * 0.7, c2[1] * 0.7, c2[2] * 0.7], [0.14, 0.3, 0.42], 0.45)
    const frost = mix3([c1[0] * 0.86, c1[1] * 0.86, c1[2] * 0.86], [0.78, 0.86, 0.92], 0.42)
    let rgb = mix3(crev, [c1[0] * 0.82, c1[1] * 0.82, c1[2] * 0.82], smooth(0.24, 0.72, cont))
    rgb = mix3(rgb, frost, smooth(0.52, 0.86, mtn) * 0.62)
    return { rgb, elev: clamp(cont * 0.5 + mtn * 0.6 - 0.14, 0, 1), spec: 0.36, glow: 0 }
  }

  if (biome === 'volcanic') {
    let rgb = mix3([0.12, 0.1, 0.09], [c2[0] * 0.82, c2[1] * 0.82, c2[2] * 0.82], smooth(0.26, 0.64, cont))
    rgb = mix3(rgb, [c1[0] * 0.88, c1[1] * 0.88, c1[2] * 0.88], smooth(0.46, 0.84, mtn) * 0.72)
    const glow = smooth(0.68, 0.82, fbm(qx * 8.5, qy * 8.5, qz * 8.5))
    return { rgb, elev: clamp(cont * 0.52 + mtn * 0.6 - 0.14, 0, 1), spec: 0.08, glow }
  }

  const craters = Math.abs(vn(qx * 14, qy * 14, qz * 14) - 0.5) * 2
  const basin: [number, number, number] = [c2[0] * 0.72, c2[1] * 0.72, c2[2] * 0.72]
  const mid: [number, number, number] = [c1[0] * 0.9, c1[1] * 0.9, c1[2] * 0.9]
  const crest = mix3(c1, [0.88, 0.84, 0.78], 0.28)
  let rgb = mix3(basin, mid, smooth(0.22, 0.72, cont))
  rgb = mix3(rgb, crest, smooth(0.5, 0.86, mtn) * 0.58)
  const cf = 0.85 + 0.26 * smooth(0.16, 0.85, craters)
  rgb = [rgb[0] * cf, rgb[1] * cf, rgb[2] * cf]
  const polar = smooth(0.8, 0.94, latAbs) * (biome === 'desert' ? 0.26 : 0.14)
  rgb = mix3(rgb, [0.76, 0.74, 0.7], polar)
  return { rgb, elev: clamp(cont * 0.5 + mtn * 0.6 - 0.14, 0, 1), spec: 0.06, glow: 0 }
}

function textureOf(THREE: Three, data: Uint8Array<ArrayBuffer>, w: number, h: number): DataTexture {
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat)
  texture.wrapS = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function getBakedPlanet(THREE: Three, body: CelestialBody, hiRes: boolean): BakedPlanet {
  const key = `${body.id}:${hiRes ? 'hi' : 'lo'}`
  const hit = CACHE.get(key)
  if (hit) return hit

  const W = hiRes ? 384 : 128
  const H = hiRes ? 192 : 64
  const albedoData = new Uint8Array(W * H * 4)
  const bumpData = new Uint8Array(W * H * 4)
  const elevGrid = new Float32Array(W * H)
  const c1 = parseHex(body.color)
  const c2 = parseHex(body.color2)
  const seed = hashSeed(body.id)

  for (let y = 0; y < H; y++) {
    // SphereGeometry puts v = 0 at the south pole.
    const v = (y + 0.5) / H
    const phi = (1 - v) * Math.PI
    const sinP = Math.sin(phi)
    const cosP = Math.cos(phi)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W
      const theta = u * Math.PI * 2
      const px = -sinP * Math.cos(theta)
      const py = cosP
      const pz = sinP * Math.sin(theta)
      const s = sampleBiome(body.biome, c1, c2, px, py, pz, seed)
      const i = y * W + x
      elevGrid[i] = s.elev
      const o = i * 4
      albedoData[o] = clamp(Math.round(s.rgb[0] * 255), 0, 255)
      albedoData[o + 1] = clamp(Math.round(s.rgb[1] * 255), 0, 255)
      albedoData[o + 2] = clamp(Math.round(s.rgb[2] * 255), 0, 255)
      // Alpha holds two values: specular in the low nibble, glow in the high one.
      const sp = Math.round(clamp(s.spec, 0, 1) * 15)
      const gl = Math.round(clamp(s.glow, 0, 1) * 15)
      albedoData[o + 3] = (gl << 4) | sp
    }
  }

  // Alpha holds the elevation.
  const strength = body.biome === 'gas' ? 0.4 : 4.2
  for (let y = 0; y < H; y++) {
    const ym = y > 0 ? y - 1 : 0
    const yp = y < H - 1 ? y + 1 : H - 1
    for (let x = 0; x < W; x++) {
      const xm = (x - 1 + W) % W
      const xp = (x + 1) % W
      const dx = (elevGrid[y * W + xp] - elevGrid[y * W + xm]) * strength
      const dy = (elevGrid[yp * W + x] - elevGrid[ym * W + x]) * strength
      const len = Math.hypot(-dx, -dy, 1) || 1
      const o = (y * W + x) * 4
      bumpData[o] = clamp(Math.round(((-dx / len) * 0.5 + 0.5) * 255), 0, 255)
      bumpData[o + 1] = clamp(Math.round(((-dy / len) * 0.5 + 0.5) * 255), 0, 255)
      bumpData[o + 2] = clamp(Math.round(((1 / len) * 0.5 + 0.5) * 255), 0, 255)
      bumpData[o + 3] = clamp(Math.round(clamp(elevGrid[y * W + x], 0, 1) * 255), 0, 255)
    }
  }

  const baked = { albedo: textureOf(THREE, albedoData, W, H), bump: textureOf(THREE, bumpData, W, H) }
  CACHE.set(key, baked)
  return baked
}
