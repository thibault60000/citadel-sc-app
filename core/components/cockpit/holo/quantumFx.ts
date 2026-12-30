import type { Three } from './engine'

export interface QuantumInput {
  state: string
  spool: number
  calibration: number
  nav: boolean
}

export function quantumFx(THREE: Three, radius: number) {
  const group = new THREE.Group()
  const ribbons = 8
  const trailPts = 16
  const orbits: { u: import('three').Vector3; v: import('three').Vector3; r: number; w: number; th: number; wob: number }[] = []
  let seed = 42
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0xffffffff
  }
  for (let i = 0; i < ribbons; i++) {
    const axis = new THREE.Vector3(rnd() * 2 - 1, rnd() * 1.5 - 0.75, rnd() * 2 - 1).normalize()
    const ref = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
    const u = new THREE.Vector3().crossVectors(axis, ref).normalize()
    const v = new THREE.Vector3().crossVectors(axis, u)
    orbits.push({
      u,
      v,
      r: radius * (0.95 + rnd() * 0.35),
      w: (1.4 + rnd() * 1.4) * (i % 2 ? 1 : -1),
      th: rnd() * Math.PI * 2,
      wob: rnd() * 6,
    })
  }

  const segPos = new Float32Array(ribbons * (trailPts - 1) * 6)
  const segCol = new Float32Array(ribbons * (trailPts - 1) * 6)
  const segGeo = new THREE.BufferGeometry()
  segGeo.setAttribute('position', new THREE.BufferAttribute(segPos, 3))
  segGeo.setAttribute('color', new THREE.BufferAttribute(segCol, 3))
  const segMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const segMesh = new THREE.LineSegments(segGeo, segMat)
  segMesh.frustumCulled = false
  group.add(segMesh)

  // Along x, since ships are modelled nose to -x.
  const streakCount = 200
  const streaks: { x: number; y: number; z: number; sp: number; tint: number }[] = []
  for (let i = 0; i < streakCount; i++) {
    const ang = rnd() * Math.PI * 2
    const rad = radius * (0.55 + Math.pow(rnd(), 0.7) * 2.2)
    streaks.push({
      x: -radius * 5 + rnd() * radius * 10,
      y: Math.sin(ang) * rad * 0.75,
      z: Math.cos(ang) * rad,
      sp: 0.65 + rnd() * 0.85,
      tint: rnd(),
    })
  }
  const wPos = new Float32Array(streakCount * 6)
  const wCol = new Float32Array(streakCount * 6)
  const wGeo = new THREE.BufferGeometry()
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3))
  wGeo.setAttribute('color', new THREE.BufferAttribute(wCol, 3))
  const wMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const wMesh = new THREE.LineSegments(wGeo, wMat)
  wMesh.frustumCulled = false
  group.add(wMesh)

  const state = { spin: 0, ready: 0, align: 0, warp: 0, flow: 0, flash: 0 }
  const tmp = new THREE.Vector3()
  const cHead = new THREE.Color(0xdff8ff)
  const cTail = new THREE.Color(0x4fd8ff)
  const cAlt = new THREE.Color(0x9a8cff)
  const ringPts = new Float32Array(trailPts * 3)
  const ringAlpha = new Float32Array(trailPts)

  function update(dt: number, now: number, q: QuantumInput | null): boolean {
    const nav = !!q?.nav
    const st = q?.state ?? 'off'
    const spool = Math.max(0, Math.min(1, q?.spool ?? 0))
    const calib = Math.max(0, Math.min(1, q?.calibration ?? 0))
    const spooling = nav && st !== 'traveling' && st !== 'cooldown' && st !== 'off'
    const wantSpin = spooling ? 0.35 + 0.65 * spool : 0
    const wantAlign = spooling ? (st === 'aligning' ? Math.max(calib, 0.15) : Math.max(calib, spool * 0.5)) : 0
    const wantReady = spooling && calib >= 0.99 ? 1 : 0
    const wantWarp = st === 'traveling' ? 1 : 0
    const k = (rate: number) => 1 - Math.exp(-dt * rate)

    state.spin += (wantSpin - state.spin) * k(2.4)
    state.ready += (wantReady - state.ready) * k(3.0)
    state.align += (wantAlign - state.align) * k(wantAlign > state.align ? 7 : 3)
    const prevWarp = state.warp
    state.warp += (wantWarp - state.warp) * k(wantWarp ? 1.4 : 1.0)
    if (prevWarp < 0.08 && state.warp >= 0.08 && wantWarp) state.flash = 1
    state.flash = Math.max(0, state.flash - dt * 2.4)
    state.flow += dt * radius * (1.2 + 28 * state.warp * state.warp)

    const visSpin = state.spin * (1 - state.warp) * (0.7 + 0.3 * state.align)
    const pulse = state.ready * (0.5 + 0.5 * Math.sin(now * 2.5))
    const activeCount = ribbons * Math.max(state.align, spool * 0.6)

    if (visSpin > 0.004) {
      let ptr = 0
      orbits.forEach((orb, idx) => {
        orb.th += dt * orb.w * (0.85 + 2.6 * state.spin * (0.3 + 0.7 * state.align) * (1 - 0.65 * state.ready))
        const vis = Math.max(0, Math.min(1, activeCount - idx))
        const rad = orb.r * (1 - 0.2 * state.ready) * (1 + 0.04 * Math.sin(now * 2 + orb.wob))
        const step = 0.06 + 0.07 * state.spin * (1 - 0.5 * state.ready)
        for (let j = 0; j < trailPts; j++) {
          const ang = orb.th - Math.sign(orb.w) * j * step
          tmp
            .copy(orb.u)
            .multiplyScalar(Math.cos(ang) * rad)
            .addScaledVector(orb.v, Math.sin(ang) * rad)
          tmp.x *= 1.25
          ringPts[j * 3] = tmp.x
          ringPts[j * 3 + 1] = tmp.y
          ringPts[j * 3 + 2] = tmp.z
          ringAlpha[j] = Math.pow(1 - j / trailPts, 1.5) * visSpin * vis * (0.8 + 0.45 * pulse)
        }
        for (let j = 0; j < trailPts - 1; j++, ptr++) {
          const o = ptr * 6
          for (let e = 0; e < 2; e++) {
            const p = j + e
            const a = ringAlpha[p]
            const col = p < 3 ? cHead : cTail
            segPos[o + e * 3] = ringPts[p * 3]
            segPos[o + e * 3 + 1] = ringPts[p * 3 + 1]
            segPos[o + e * 3 + 2] = ringPts[p * 3 + 2]
            segCol[o + e * 3] = col.r * a
            segCol[o + e * 3 + 1] = col.g * a
            segCol[o + e * 3 + 2] = col.b * a
          }
        }
      })
      segGeo.attributes.position.needsUpdate = true
      segGeo.attributes.color.needsUpdate = true
      segMesh.visible = true
    } else {
      segMesh.visible = false
    }

    const warp = state.warp
    if (warp > 0.004) {
      const span = radius * 10
      const half = span * 0.5
      for (let i = 0; i < streakCount; i++) {
        const s = streaks[i]
        const raw = (((s.x + state.flow * s.sp + half) % span) + span) % span
        const x = raw - half
        const len = radius * (0.12 + 1.9 * warp * warp * s.sp)
        const fadeIn = Math.min(1, (x + half) / (radius * 2.2))
        const fadeOut = Math.min(1, (half - x) / (radius * 1.4))
        const bright = warp * fadeIn * fadeOut * (0.55 + 0.45 * s.tint)
        const o = i * 6
        wPos[o] = x
        wPos[o + 1] = s.y
        wPos[o + 2] = s.z
        wPos[o + 3] = x + len
        wPos[o + 4] = s.y * (1 + 0.02 * warp)
        wPos[o + 5] = s.z * (1 + 0.02 * warp)
        const col = s.tint > 0.72 ? cAlt : s.tint > 0.35 ? cHead : cTail
        wCol[o] = col.r * bright
        wCol[o + 1] = col.g * bright
        wCol[o + 2] = col.b * bright
        wCol[o + 3] = 0
        wCol[o + 4] = 0
        wCol[o + 5] = 0
      }
      wGeo.attributes.position.needsUpdate = true
      wGeo.attributes.color.needsUpdate = true
      wMesh.visible = true
    } else {
      wMesh.visible = false
    }

    return visSpin > 0.004 || warp > 0.004 || state.flash > 0.004
  }

  return {
    group,
    state,
    update,
    dispose() {
      segGeo.dispose()
      segMat.dispose()
      wGeo.dispose()
      wMat.dispose()
    },
  }
}

export type QuantumFx = ReturnType<typeof quantumFx>
