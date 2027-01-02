import type { BufferGeometry, Group, Mesh, Texture } from 'three'
import { creasesOf, glassTest } from '../../../lib/ships/hull'
import { aim, silhouette } from './camera'
import type { Mods, View } from './engine'
import {
  depthPrepassMaterial,
  glassMaterial,
  hullMaterial,
  MAX_FACES,
  projectorPedestal,
  quantumFx,
  shieldMaterial,
  type ProjectorPedestal,
  type QuantumFx,
  type QuantumInput,
} from './materials'
import { loadModularPilot, type ModularPilot, type PilotGearInput } from './pilotLoader'

export interface Colors {
  mark: string
  warn: string
  alert: string
}

export interface HoloState {
  // From 0 to 1. Null when not sent.
  health: number | null
  // Null without shields.
  faces: number[] | null
  // The game's own hit light.
  hit: boolean
  spin: boolean
  // From 0 to 1, in the order of BODY_PARTS.
  wounds: number[]
  colors: Colors
  quantum?: QuantumInput | null
  topDown?: boolean
  alarm?: boolean
  gear?: PilotGearInput | null
}

export interface HoloView extends View {
  set(s: HoloState): void
  drag(dx: number): void
  dispose(): void
}

const SPIN_SHIP = 0.52
const SPIN_BODY = 0.44
const FADE = 1.4
const decay = (x: number, dt: number) => (x < 0.01 ? 0 : x * Math.exp((-dt * 4) / FADE))
const TALL = 0.8
// The nose points to -x, so this yaw puts the camera behind the engines.
const REAR_YAW = Math.PI / 2 - 0.12
const FOV = 26
const circle = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2)

interface Pose {
  lift: number
  turn: (t: number) => number
  range: number[] | null
}

export function holoView(mods: Mods, canvas: HTMLCanvasElement, kind: 'ship' | 'body', model: Group, env: Texture): HoloView {
  const { THREE } = mods
  const scene = new THREE.Scene()
  scene.environment = env
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 80)
  const pivot = new THREE.Group()
  scene.add(pivot)

  const depthMat = depthPrepassMaterial(THREE, kind === 'body')
  const hull = hullMaterial(THREE, kind === 'body')
  const glass = glassMaterial(THREE)
  const lines = new THREE.LineBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending })
  const shield = kind === 'ship' ? shieldMaterial(THREE) : null

  const shape = model.clone(true)
  let bubble: Mesh | null = null
  let fitted = ''

  const meshes: Mesh[] = []
  shape.traverse((o) => void ((o as Mesh).isMesh && meshes.push(o as Mesh)))
  const isGlass = kind === 'ship' ? glassTest(meshes) : () => false
  const depthClones: Mesh[] = []

  for (const o of meshes) {
    if (isGlass(o)) {
      o.material = glass
      o.renderOrder = 3
    } else {
      const pre = new THREE.Mesh(o.geometry, depthMat)
      pre.renderOrder = 0
      o.add(pre)
      depthClones.push(pre)

      o.material = hull.material
      o.renderOrder = 1
      if (kind === 'ship') {
        const crease = new THREE.LineSegments(creasesOf(THREE, o.geometry), lines)
        crease.renderOrder = 2
        o.add(crease)
      }
    }
  }

  pivot.add(shape)
  pivot.updateMatrixWorld(true)

  const box = new THREE.Box3().setFromObject(shape)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const maxSpan = Math.max(size.x, size.y, size.z, 0.6)
  hull.u.uTop.value = Math.max(0.6, size.y)

  if (shield) {
    bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), shield)
    bubble.scale.set(Math.max(0.2, size.x * 0.6), Math.max(0.15, size.y * 0.72 + 0.08), Math.max(0.2, size.z * 0.6))
    bubble.position.copy(center)
    bubble.renderOrder = 4
    pivot.add(bubble)
    pivot.updateMatrixWorld(true)
  }

  const pedestal: ProjectorPedestal = projectorPedestal(THREE, maxSpan * 0.62, Math.max(0.55, size.y * 0.95))
  pedestal.group.position.set(center.x, box.min.y - maxSpan * 0.04, center.z)
  scene.add(pedestal.group)

  const qfx: QuantumFx | null = kind === 'ship' ? quantumFx(THREE, maxSpan * 0.62) : null
  if (qfx) {
    qfx.group.position.copy(center)
    pivot.add(qfx.group)
  }

  let outline = silhouette(THREE, shape, bubble)

  let modularPilot: ModularPilot | null = null
  let alive = true
  const refitPilot = (mp: ModularPilot) => {
    mp.root.updateMatrixWorld(true)
    const mb = new THREE.Box3().setFromObject(mp.root)
    const ms = mb.getSize(new THREE.Vector3())
    const mc = mb.getCenter(new THREE.Vector3())
    pedestal.group.position.set(mc.x, mb.min.y - 0.02, mc.z)
    hull.u.uTop.value = Math.max(0.6, ms.y)
    outline = silhouette(THREE, mp.root, null)
    fitted = ''
    view.dirty = true
  }
  if (kind === 'body') {
    // Hidden until the player's own figure has loaded, or failed to: two figures in a row look like a bug.
    shape.visible = false
    void loadModularPilot(mods, hull.material, depthMat, () => {
      if (alive && modularPilot) refitPilot(modularPilot)
    }).then((mp) => {
      if (!alive) return mp?.dispose()
      if (!mp) {
        shape.visible = true
        view.dirty = true
        return
      }
      modularPilot = mp
      pivot.add(mp.root)
      if (state) mp.update(state.gear, state.wounds, 0)
      refitPilot(mp)
    })
  }

  const pose = (aspect: number, topDown: boolean): Pose => {
    if (kind === 'body') return { lift: 0.1, turn: (t) => t, range: circle }
    if (topDown) return { lift: 1.46, turn: () => -Math.PI / 2, range: [-Math.PI / 2] }
    if (aspect < TALL) {
      return { lift: 0.62, turn: (t) => t, range: circle }
    }
    return { lift: 0.34 + 0.34 * Math.min(1, Math.max(0, (2 - aspect) / 1.2)), turn: (t) => t, range: circle }
  }

  let current = pose(1, false)
  let clock = kind === 'ship' ? -Math.PI * 0.72 : Math.PI * 0.12
  let vyaw = 0
  let dragIdle = 0
  let qtChase = 0
  let state: HoloState | null = null
  const flash = new Array<number>(MAX_FACES).fill(0)
  const ripple = new Array<number>(MAX_FACES).fill(0)
  let shieldOpacity = 1
  let hit = 0
  let camBase: { target: import('three').Vector3; dist: number; lift: number } | null = null

  const frame = (a: number) => {
    const spin = !!state?.spin
    const topDown = !!state?.topDown
    const key = `${a.toFixed(3)}|${spin}|${topDown}`
    if (key === fitted) return
    fitted = key
    current = pose(a, topDown)
    camBase = aim(THREE, camera, outline, current.lift, spin && !topDown && current.range ? current.range : [current.turn(clock)], a)
  }

  const tint = (s: HoloState) => {
    const h = kind === 'body' ? null : s.health
    const c = h === null || h >= 0.5 ? s.colors.mark : h >= 0.25 ? s.colors.warn : s.colors.alert
    hull.u.rim.value.set(c)
    hull.u.alert.value.set(s.colors.alert)
    hull.u.dmg.value = kind === 'ship' && h !== null ? Math.max(0, Math.min(1, 1 - h)) : 0
    hull.u.woundsA.value.fromArray(s.wounds, 0)
    hull.u.woundsB.value.fromArray(s.wounds, 3)
    hull.u.flicker.value = h !== null && h < 0.12 ? 1 : 0
    lines.color.set(c)
    glass.uniforms.uColor.value.set(c)
    pedestal.uColor.value.set(c)
    shield?.uniforms.tint.value.set(s.colors.mark)
  }

  const turn = (dt: number, inQtTravel: boolean) => {
    if (dragIdle > 0) dragIdle = Math.max(0, dragIdle - dt)

    if (inQtTravel && !state?.topDown) {
      vyaw = 0
      const diff = Math.atan2(Math.sin(REAR_YAW - clock), Math.cos(REAR_YAW - clock))
      clock += diff * (1 - Math.exp(-dt * 6.5))
    } else if (Math.abs(vyaw) > 0.0005) {
      clock += vyaw
      vyaw *= Math.pow(0.08, dt)
    } else if (state?.spin && !state?.topDown && dragIdle <= 0) {
      const rate = kind === 'ship' ? SPIN_SHIP : SPIN_BODY
      clock += dt * rate
    }
  }

  const placeCamera = (now: number) => {
    const yaw = current.turn(clock)
    if (camBase && !state?.topDown) {
      const orbitYaw = kind === 'ship' ? yaw : -yaw
      const normalLift = Math.max(0.06, camBase.lift + (kind === 'ship' ? 0.08 * Math.sin(now * 0.55) : 0.04 * Math.sin(now * 0.65)))
      const chaseLift = 0.22 + 0.015 * Math.sin(now * 1.4)
      const lift = normalLift + (chaseLift - normalLift) * qtChase
      const dist = camBase.dist * (1 - 0.08 * qtChase)
      const cl = Math.cos(lift)
      const sl = Math.sin(lift)
      camera.position.set(camBase.target.x + Math.sin(orbitYaw) * cl * dist, camBase.target.y + sl * dist, camBase.target.z + Math.cos(orbitYaw) * cl * dist)
      const wantFov = FOV + 8 * qtChase
      if (Math.abs(camera.fov - wantFov) > 0.05) {
        camera.fov = wantFov
        camera.updateProjectionMatrix()
      }
      camera.lookAt(camBase.target)
      pivot.rotation.y = 0
    } else {
      pivot.rotation.y = yaw
    }
  }

  const sway = (now: number) => {
    if (qtChase > 0.5) {
      shape.rotation.x = Math.sin(now * 1.8) * 0.025 + Math.sin(now * 28) * 0.004
      shape.rotation.z = Math.cos(now * 1.3) * 0.018
      shape.position.y = Math.sin(now * 2.4) * maxSpan * 0.01
    } else {
      shape.rotation.z = Math.sin(now * 0.9) * 0.045
      shape.rotation.x = Math.cos(now * 0.65) * 0.03
      shape.position.y = Math.sin(now * 1.35) * maxSpan * 0.018
    }
  }

  const shake = (dt: number, now: number) => {
    hit = decay(hit, dt)
    hull.u.hit.value = hit
    if (hit > 0.01) {
      const amp = hit * maxSpan * 0.022
      shape.position.x = Math.sin(now * 85) * amp
      shape.position.z = Math.cos(now * 115) * amp
    } else if (shape.position.x !== 0 || shape.position.z !== 0) {
      shape.position.x = 0
      shape.position.z = 0
    }
  }

  // Returns true while a hit or a fade is still playing.
  const fadeShield = (dt: number) => {
    const qt = state?.quantum ?? null
    let shieldAnim = false
    for (let i = 0; i < MAX_FACES; i++) {
      if (flash[i] > 0.01) {
        flash[i] = decay(flash[i], dt)
        ripple[i] = Math.min(1, ripple[i] + dt * 0.95)
        shieldAnim = true
      } else {
        flash[i] = 0
        ripple[i] = 0
      }
    }
    const inNavOrQt = !!(qt && (qt.nav || qt.state === 'traveling' || qt.state === 'cooldown'))
    const wantShield = !state?.topDown && !inNavOrQt && (state?.faces?.some((x) => x > 0.005) ?? false) ? 1 : 0
    if (Math.abs(shieldOpacity - wantShield) > 0.005) {
      shieldOpacity += Math.sign(wantShield - shieldOpacity) * Math.min(Math.abs(wantShield - shieldOpacity), dt / 0.75)
      shieldAnim = true
    } else {
      shieldOpacity = wantShield
    }
    if (shield && bubble) {
      shield.uniforms.flash.value = flash
      shield.uniforms.ripple.value = ripple
      shield.uniforms.opacity.value = shieldOpacity * shieldOpacity * (3 - 2 * shieldOpacity)
      bubble.visible = shieldOpacity > 0.005
    }
    return shieldAnim
  }

  const view: HoloView = {
    canvas,
    scene,
    camera,
    dirty: true,
    frame,
    drag(dx: number) {
      clock += dx * 0.012
      vyaw = dx * 0.008
      dragIdle = 2.0
      view.dirty = true
    },
    tick(dt, now) {
      hull.u.uTime.value = now
      pedestal.uTime.value = now

      const qt = state?.quantum ?? null
      const inQtTravel = kind === 'ship' && qt?.state === 'traveling'
      // 0 is the normal orbit, 1 the chase view during a jump.
      const chaseTarget = inQtTravel && !state?.topDown ? 1 : 0
      qtChase += (chaseTarget - qtChase) * (1 - Math.exp(-dt * 4.5))
      if (Math.abs(qtChase - chaseTarget) < 0.002) qtChase = chaseTarget

      pedestal.group.visible = !inQtTravel
      if (pedestal.group.children[1]) pedestal.group.children[1].visible = !state?.topDown && !inQtTravel
      if (pedestal.group.children[2]) pedestal.group.children[2].visible = !state?.topDown && !inQtTravel
      if (shield) shield.uniforms.time.value = now
      if (modularPilot && state) modularPilot.update(state.gear, state.wounds, now)

      turn(dt, inQtTravel)
      placeCamera(now)
      if (kind === 'ship' && !state?.topDown) sway(now)
      shake(dt, now)
      const shieldAnim = fadeShield(dt)

      let qtActive = false
      if (qfx) {
        qtActive = qfx.update(dt, now, qt)
        hull.u.flash.value = qfx.state.flash
      }

      hull.u.alarm.value = state?.alarm ? 0.45 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(now * 6.5), 2) : 0
      lines.opacity = 0.34 + 0.48 * hit + 0.35 * hull.u.flash.value

      return !!state?.spin || Math.abs(vyaw) > 0.0005 || hit > 0 || shieldAnim || qtActive || !!state?.alarm || hull.u.flicker.value > 0 || !state?.topDown
    },
    set(s) {
      const before = state
      state = s
      tint(s)
      if (!before && kind === 'ship' && s.quantum?.state === 'traveling' && !s.topDown) {
        clock = REAR_YAW
        qtChase = 1
      }
      if (before) {
        if (kind === 'ship' && ((s.health !== null && before.health !== null && s.health < before.health - 0.002) || (s.hit && !before.hit))) hit = 1
        if (s.faces && before.faces) {
          s.faces.forEach((x, i) => {
            if (i < MAX_FACES && x < (before.faces![i] ?? x) - 0.002) {
              flash[i] = 1
              ripple[i] = 0
            }
          })
        }
      }
      if (s.spin !== before?.spin || s.topDown !== before?.topDown) fitted = ''
      if (shield && bubble) {
        const f = s.faces ?? []
        const n = Math.min(MAX_FACES, f.length)
        shield.uniforms.count.value = n
        shield.uniforms.faces.value = Array.from({ length: MAX_FACES }, (_, i) => (i < n ? Math.max(0, Math.min(1, f[i])) : 0))
      }
      view.dirty = true
    },
    dispose() {
      alive = false
      modularPilot?.dispose()
      depthMat.dispose()
      depthClones.forEach((m) => m.removeFromParent())
      hull.material.dispose()
      glass.dispose()
      lines.dispose()
      pedestal.dispose()
      qfx?.dispose()
      shield?.dispose()
      ;(bubble?.geometry as BufferGeometry | undefined)?.dispose()
    },
  }
  return view
}
