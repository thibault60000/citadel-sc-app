import type { Gauge, PlayerView, TelemetryView } from './telemetry-view'

export type Moment =
  | 'seated'
  | 'left-seat'
  | 'took-off'
  | 'landed'
  | 'quantum-start'
  | 'quantum-end'
  | 'health-zero'
  | 'respawned'
  | 'armistice-in'
  | 'armistice-out'
  | 'crimestat-up'
  | 'crimestat-down'
  | 'ship-changed'

export function moments(prev: TelemetryView | null, next: TelemetryView): Moment[] {
  if (!prev) return []
  const out: Moment[] = []
  const a = prev.player
  const b = next.player
  if (a && b && !a.stale && !b.stale) {
    if (a.locomotion !== 'seated' && b.locomotion === 'seated') out.push('seated')
    if (a.locomotion === 'seated' && b.locomotion && b.locomotion !== 'seated') out.push('left-seat')
    const ha = a.vitals?.health?.current
    const hb = b.vitals?.health?.current
    if (ha !== undefined && hb !== undefined) {
      if (ha > 0 && hb <= 0) out.push('health-zero')
      if (ha <= 0 && hb > 0) out.push('respawned')
    }
    if (a.location && b.location && a.location.armistice !== b.location.armistice) out.push(b.location.armistice ? 'armistice-in' : 'armistice-out')
    if (b.crimeStat > a.crimeStat) out.push('crimestat-up')
    if (b.crimeStat < a.crimeStat) out.push('crimestat-down')
  }
  const sa = prev.ship
  const sb = next.ship
  if (sa && sb && !sb.stale) {
    if (sa.className && sb.className && sa.className !== sb.className) out.push('ship-changed')
    else {
      if (sa.landed && !sb.landed) out.push('took-off')
      if (!sa.landed && sb.landed) out.push('landed')
      const qa = sa.quantum?.state
      const qb = sb.quantum?.state
      if (qa !== 'traveling' && qb === 'traveling') out.push('quantum-start')
      if (qa === 'traveling' && qb !== 'traveling') out.push('quantum-end')
    }
  }
  return out
}

// Our own thresholds, not the game's.

export type ConditionId =
  | 'health'
  | 'oxygen'
  | 'thirst'
  | 'hunger'
  | 'body-cold'
  | 'body-hot'
  | 'intoxicated'
  | 'radiation'
  | 'unbreathable'
  | 'cold'
  | 'hot'
  | 'crimestat'
  | 'armistice'
export interface Condition {
  id: ConditionId
  level: 'info' | 'warn' | 'alert'
  // In the displayed unit.
  value: number | null
}

export function conditions(p: PlayerView | null): Condition[] {
  if (!p || p.stale) return []
  const out: Condition[] = []
  const vit = p.vitals
  const ratio = (g: Gauge | null | undefined) => g?.ratio ?? null
  const low = (id: ConditionId, r: number | null, warn: number, alert: number) => {
    if (r !== null && r < warn) out.push({ id, level: r < alert ? 'alert' : 'warn', value: r })
  }
  low('health', ratio(vit?.health), 0.5, 0.25)
  low('oxygen', ratio(vit?.oxygen), 0.5, 0.2)
  low('thirst', ratio(vit?.thirst), 0.3, 0.1)
  low('hunger', ratio(vit?.hunger), 0.3, 0.1)
  const bt = vit?.bodyTemp?.current
  if (bt !== undefined && bt > 0) {
    if (bt < 35) out.push({ id: 'body-cold', level: bt < 33 ? 'alert' : 'warn', value: bt })
    if (bt > 38.5) out.push({ id: 'body-hot', level: bt > 40 ? 'alert' : 'warn', value: bt })
  }
  if (vit && vit.intoxication > 0) out.push({ id: 'intoxicated', level: vit.intoxication > 0.5 ? 'alert' : 'warn', value: vit.intoxication })
  const env = p.env
  if (env) {
    if (env.radiation > 0) out.push({ id: 'radiation', level: env.radiation > 1 ? 'alert' : 'warn', value: env.radiation })
    if (!env.breathable) out.push({ id: 'unbreathable', level: 'info', value: null })
    if (env.temperature < -20 && env.temperature > -250) out.push({ id: 'cold', level: env.temperature < -60 ? 'alert' : 'warn', value: env.temperature })
    if (env.temperature > 45) out.push({ id: 'hot', level: env.temperature > 70 ? 'alert' : 'warn', value: env.temperature })
  }
  if (p.crimeStat > 0) out.push({ id: 'crimestat', level: 'alert', value: p.crimeStat })
  if (p.location?.armistice) out.push({ id: 'armistice', level: 'info', value: null })
  const rank = { alert: 0, warn: 1, info: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level])
}
