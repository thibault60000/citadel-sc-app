// The set of warnings is inspired by the SpoonerSystems overlay.
import type { Party } from './party'
import { isLit, shipOf } from './telemetry-read'
import type { ShipView, TelemetryView } from './telemetry-view'

export type WarningId = 'incoming' | 'pull' | 'oxygen' | 'overdose' | 'lock' | 'shields' | 'terrain' | 'radar' | 'hull' | 'gear' | 'rrr'

export interface WarningDef {
  id: WarningId
  level: 'critical' | 'major' | 'minor'
  label: string
  say: string
  gap: number
  once?: boolean
}

export const WARNINGS: WarningDef[] = [
  {
    id: 'incoming',
    level: 'critical',
    label: 'INCOMING MISSILE',
    say: 'Incoming missile! Flares!',
    gap: 3,
  },
  { id: 'pull', level: 'critical', label: 'PULL UP', say: 'Pull up! Pull up!', gap: 2.5 },
  {
    id: 'oxygen',
    level: 'critical',
    label: 'HELMET / OXYGEN',
    say: 'Oxygen alert. Check your helmet.',
    gap: 4.5,
  },
  {
    id: 'overdose',
    level: 'critical',
    label: 'MEDICAL OVERDOSE',
    say: 'Medical overdose. Stop healing.',
    gap: 8,
  },
  { id: 'lock', level: 'major', label: 'MISSILE LOCK', say: 'Missile lock.', gap: 6 },
  { id: 'shields', level: 'major', label: 'SHIELDS DOWN', say: 'Shields down.', gap: 12 },
  { id: 'terrain', level: 'major', label: 'TERRAIN CLOSE', say: 'Terrain.', gap: 10, once: true },
  { id: 'radar', level: 'minor', label: 'RADAR LOCK', say: 'Radar lock.', gap: 10, once: true },
  { id: 'hull', level: 'major', label: 'HULL CRITICAL', say: 'Hull critical.', gap: 15 },
  { id: 'gear', level: 'minor', label: 'GEAR DOWN IN FLIGHT', say: 'Retract landing gear.', gap: 12 },
  {
    id: 'rrr',
    level: 'minor',
    label: 'RRR REMINDER',
    say: 'Need to repair, rearm, or refuel?',
    gap: 600,
    once: true,
  },
]

interface Voice {
  t: (text: string) => string
  locale: string
}

export interface VoicePrefs {
  enabled: boolean
  tones: boolean
  speech: boolean
  volume: number // From 0 to 100.
  pace: 'calm' | 'normal' | 'urgent'
  repeat: 'once' | 'less' | 'steady' | 'more'
  lowFly: boolean
  rrrCheck: boolean
  muted: Partial<Record<WarningId, boolean>>
}

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  enabled: true,
  tones: true,
  speech: true,
  volume: 80,
  pace: 'normal',
  repeat: 'steady',
  lowFly: false,
  rrrCheck: true,
  muted: {},
}

export interface WarningTracker {
  groundElev: number | null
  groundLow: number | null
  flown: number
  lastT: number
  lastSink: number | null
  brake: number
  groundState: '' | 'terrain' | 'pull'
  shieldsSeenUp: boolean
  lastShip: string | null
  gearDownAt: number
  wasLanded: boolean
  landedAt: number
  lastAtcAt: number
  rrrAt: number
}

export function createWarningTracker(): WarningTracker {
  return {
    groundElev: null,
    groundLow: null,
    flown: 0,
    lastT: 0,
    lastSink: null,
    brake: 0,
    groundState: '',
    shieldsSeenUp: false,
    lastShip: null,
    gearDownAt: 0,
    wasLanded: false,
    landedAt: 0,
    lastAtcAt: 0,
    rrrAt: 0,
  }
}

export interface ActiveThreat {
  id: WarningId
  level: 'critical' | 'major' | 'minor'
  label: string
}

interface ShipMoment {
  ship: ShipView
  inQt: boolean
  powerOff: boolean
}

function warnPerson(v: TelemetryView, party: Party | null | undefined, active: Set<WarningId>) {
  const vit = v.player?.vitals
  const env = v.player?.env
  const helmetWhere = party?.helmetWhere ?? 'on'
  const o2Low = !!env && !env.breathable && !v.aboard && (helmetWhere !== 'on' || (vit?.oxygen?.ratio ?? 1) < 0.5)
  if (o2Low) active.add('oxygen')
  if ((vit?.intoxication ?? 0) >= 2) active.add('overdose')
}

function warnLocks({ ship, inQt, powerOff }: ShipMoment, active: Set<WarningId>) {
  const ann = ship.annunciators
  if (ann?.misl === 'major-flash') active.add('incoming')
  else if (isLit(ann?.misl)) active.add('lock')
  else if (!ship.landed && !powerOff && !inQt && isLit(ann?.radr)) active.add('radar')
}

// Warns only if the shields were up before, so a ship that starts without them stays quiet.
function warnShields({ ship, inQt, powerOff }: ShipMoment, tr: WarningTracker, active: Set<WarningId>) {
  const shipKey = ship.className ?? ship.name ?? null
  const shieldsEligible = ship.masterMode === 'scm' && !inQt && !powerOff && ship.power?.shield_generators !== false
  if (!shieldsEligible || shipKey !== tr.lastShip) tr.shieldsSeenUp = false
  tr.lastShip = shipKey
  if (shieldsEligible && ship.shields) {
    const hasAny = ship.shields.level >= 0.01 || ship.shields.faces.some((f) => f >= 0.01)
    if (hasAny) tr.shieldsSeenUp = true
    else if (tr.shieldsSeenUp && !ship.landed) active.add('shields')
  }
}

function warnGear(v: TelemetryView, ship: ShipView, tr: WarningTracker, nowMs: number, active: Set<WarningId>) {
  const ins = ship.instruments
  const gearOut = ship.gear === 'deployed' || ship.gear === 'deploying'
  const nearGround = ins != null && ins.radarAltitude > 0 && ins.radarAltitude < 30
  if (v.ground || ship.landed || !gearOut) {
    tr.gearDownAt = 0
  } else {
    if (!tr.gearDownAt) tr.gearDownAt = nowMs
    if (nowMs - tr.gearDownAt >= 10_000 && !nearGround) active.add('gear')
  }
}

// Out of radar range, the ground is taken from the last readings: the latest one nearby, the lowest one further on.
function heightFromMemory(tr: WarningTracker, alt: number | null): number | null {
  if (alt === null || alt <= 10) return null
  return alt - ((tr.flown < 15_000 ? tr.groundElev : tr.groundLow) ?? alt)
}

// A state already shown gets 10% more margin, so it does not flicker.
function groundStateOf(ins: NonNullable<ShipView['instruments']>, tr: WarningTracker, dt: number): WarningTracker['groundState'] {
  const hasRadar = ins.radarAltitude > 0 && ins.radarAltitude < 20_000
  const alt = ins.altitude
  tr.flown += ins.speed * dt
  if (hasRadar && alt !== null && alt > 10) {
    tr.groundElev = alt - ins.radarAltitude
    tr.flown = 0
    if (tr.groundLow === null || tr.groundElev < tr.groundLow) tr.groundLow = tr.groundElev
  }
  const agl = hasRadar ? ins.radarAltitude : heightFromMemory(tr, alt)
  const sink = -ins.vsi
  if (dt > 0 && tr.lastSink !== null && dt < 1) {
    tr.brake += ((tr.lastSink - sink) / dt - tr.brake) * (1 - Math.exp(-dt / 0.3))
  } else {
    tr.brake = 0
  }
  tr.lastSink = sink
  const brakingSafe = tr.brake > 4 && (sink * sink) / (2 * tr.brake) < (agl ?? 9999) * 0.85
  if (agl === null || ins.speed < 50 || sink < (hasRadar ? 10 : 40) || agl < -20 || brakingSafe) return ''
  const secondsLeft = agl / sink
  if (secondsLeft <= 3 * (tr.groundState === 'pull' ? 1.1 : 1)) return 'pull'
  return secondsLeft <= 10 * (tr.groundState ? 1.1 : 1) ? 'terrain' : ''
}

function warnService(v: TelemetryView, landed: boolean, party: Party | null | undefined, tr: WarningTracker, nowMs: number, active: Set<WarningId>) {
  const atcAt = party?.atcAt ?? 0
  if (atcAt > tr.lastAtcAt) {
    tr.lastAtcAt = atcAt
    if (landed && nowMs - atcAt < 20_000) tr.rrrAt = nowMs
  }
  if (landed) {
    if (!tr.wasLanded) tr.landedAt = nowMs
    tr.wasLanded = true
  } else if (tr.wasLanded) {
    tr.wasLanded = false
    if (v.player?.location?.armistice && nowMs - tr.landedAt >= 5_000) tr.rrrAt = nowMs
  }
  if (nowMs - tr.rrrAt < 6_000) active.add('rrr')
}

export function evaluateWarnings(
  v: TelemetryView,
  party: Party | null | undefined,
  tr: WarningTracker,
  prefs: Pick<VoicePrefs, 'lowFly' | 'rrrCheck'>,
  nowMs = Date.now(),
): WarningId[] {
  const active = new Set<WarningId>()
  const nowS = nowMs / 1000
  const dt = tr.lastT ? Math.min(2, Math.max(0, nowS - tr.lastT)) : 0
  tr.lastT = nowS

  warnPerson(v, party, active)
  const ship = shipOf(v)
  if (ship) {
    const qt = ship.quantum?.state
    const inQt = qt === 'traveling' || qt === 'cooldown'
    const powerOff = ship.power?.powerplants === false || ship.annunciators?.pwr === 'off'
    const { landed, instruments: ins } = ship
    const now = { ship, inQt, powerOff }
    warnLocks(now, active)
    warnShields(now, tr, active)
    if (!landed && !powerOff && ship.hull !== null && ship.hull > 0 && ship.hull <= 0.35) {
      active.add('hull')
    }

    warnGear(v, ship, tr, nowMs, active)

    const watchGround = !v.ground && !prefs.lowFly && !landed && !inQt
    tr.groundState = watchGround && ins ? groundStateOf(ins, tr, dt) : ''
    if (tr.groundState) active.add(tr.groundState)

    if (!v.ground && prefs.rrrCheck) warnService(v, landed, party, tr, nowMs, active)
  } else {
    tr.gearDownAt = 0
    tr.groundState = ''
    tr.wasLanded = false
  }

  return WARNINGS.filter((w) => active.has(w.id)).map((w) => w.id)
}

export function topThreat(active: WarningId[]): ActiveThreat | null {
  for (const w of WARNINGS) {
    if (active.includes(w.id)) return { id: w.id, level: w.level, label: w.label }
  }
  return null
}

export class CockpitAudio {
  private ctx: AudioContext | null = null
  private nextAt = new Map<WarningId, number>()
  private speaking: WarningId | null = null

  private beep(level: WarningDef['level'], vol: number) {
    if (typeof window === 'undefined' || !window.AudioContext) return
    try {
      this.ctx ??= new AudioContext()
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      const now = this.ctx.currentTime
      const gain = this.ctx.createGain()
      gain.gain.setValueAtTime(0.001, now)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.02, vol * 0.22), now + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, now + (level === 'critical' ? 0.34 : 0.22))
      gain.connect(this.ctx.destination)

      const osc = this.ctx.createOscillator()
      osc.type = level === 'critical' ? 'sawtooth' : level === 'major' ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(level === 'critical' ? 880 : level === 'major' ? 620 : 520, now)
      if (level === 'critical') osc.frequency.setValueAtTime(1180, now + 0.14)
      osc.connect(gain)
      osc.start(now)
      osc.stop(now + 0.36)
    } catch {
      // Browsers block audio until the page is clicked.
    }
  }

  speak(def: WarningDef, voice: Voice, prefs: VoicePrefs) {
    const vol = Math.max(0.05, Math.min(1, prefs.volume / 100))
    if (prefs.tones) this.beep(def.level, vol)
    if (!prefs.speech || typeof speechSynthesis === 'undefined') return
    try {
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(voice.t(def.say))
      u.lang = voice.locale
      u.rate = prefs.pace === 'urgent' ? 1.18 : prefs.pace === 'calm' ? 0.96 : 1.08
      u.volume = vol
      this.speaking = def.id
      u.onend = u.onerror = () => {
        if (this.speaking === def.id) this.speaking = null
      }
      speechSynthesis.speak(u)
    } catch {
      this.speaking = null
    }
  }

  tick(active: WarningId[], voice: Voice, prefs: VoicePrefs) {
    if (!prefs.enabled) return
    const now = performance.now() / 1000
    const paceMul = prefs.pace === 'urgent' ? 0.6 : prefs.pace === 'calm' ? 1.6 : 1
    const repMul = prefs.repeat === 'more' ? 0.75 : prefs.repeat === 'less' ? 1.6 : 1

    for (const id of [...this.nextAt.keys()]) {
      if (!active.includes(id)) this.nextAt.delete(id)
    }
    for (const id of active) {
      if (prefs.muted[id]) continue
      const def = WARNINGS.find((w) => w.id === id)
      if (!def) continue
      const due = this.nextAt.get(id) ?? 0
      if (now < due) continue
      if (this.speaking) {
        const curIdx = WARNINGS.findIndex((w) => w.id === this.speaking)
        const nextIdx = WARNINGS.findIndex((w) => w.id === id)
        if (curIdx >= 0 && curIdx <= nextIdx) continue
      }
      this.speak(def, voice, prefs)
      this.nextAt.set(id, prefs.repeat === 'once' || def.once ? Infinity : now + Math.max(1.5, def.gap * paceMul * repMul))
      break
    }
  }
}
