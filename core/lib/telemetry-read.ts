import type { Light, ShipView, TelemetryView } from './telemetry-view'

export const shipOf = (v: TelemetryView) => (v.aboard ? v.ship : null)

export const isLit = (light: Light | undefined) => !!light && (light.startsWith('minor') || light.startsWith('major'))

export const wrap360 = (deg: number) => ((deg % 360) + 360) % 360

// The radar altimeter only means something below 20 km.
export const RADAR_CEILING = 20_000

export const altitudeOf = (ins: NonNullable<ShipView['instruments']>) => ins.altitude ?? (ins.radarAltitude < RADAR_CEILING ? ins.radarAltitude : null)

export function shieldFaces(ship: ShipView | null): number[] | null {
  if (!ship?.shields) return null
  return ship.shields.faces.length ? ship.shields.faces : [ship.shields.level]
}

export const countermeasure = (v: TelemetryView, type: 'decoy' | 'noise') => v.weapons?.countermeasures.find((x) => x.type === type)?.amount
