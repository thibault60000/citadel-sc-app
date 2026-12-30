import type { CustomMarker, SysId } from './mapCatalog'

type SharedMarker = Omit<CustomMarker, 'id' | 'at'>

export function encodeMarkerCode(m: SharedMarker): string {
  const payload = JSON.stringify([m.sys, m.body ?? '', Math.round(m.lat * 100) / 100, Math.round(m.lon * 100) / 100, m.name.slice(0, 32), m.note.slice(0, 48)])
  const b64 =
    typeof btoa === 'function'
      ? btoa(unescape(encodeURIComponent(payload)))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '')
      : ''
  return `CIT-MK-${b64}`
}

export function decodeMarkerCode(code: string): SharedMarker | null {
  try {
    const raw = code
      .trim()
      .replace(/^CIT-MK-/i, '')
      .replace(/-/g, '+')
      .replace(/_/g, '/')
    const pad = raw + '='.repeat((4 - (raw.length % 4)) % 4)
    const parsed = JSON.parse(decodeURIComponent(escape(atob(pad)))) as unknown[]
    if (!Array.isArray(parsed) || parsed.length < 5) return null
    const sys = parsed[0] as SysId
    if (!['stanton', 'pyro', 'nyx'].includes(sys)) return null
    return {
      sys,
      body: typeof parsed[1] === 'string' && parsed[1] ? parsed[1] : null,
      lat: Number(parsed[2]) || 0,
      lon: Number(parsed[3]) || 0,
      name: String(parsed[4] || 'Marker').slice(0, 32),
      note: String(parsed[5] || '').slice(0, 48),
    }
  } catch {
    return null
  }
}
