// Signs the app's calls to the site with an HMAC of the time and the address. The key is not in the public code.

export const APP_HEADER = 'x-citadelle-app'
export const TIME_HEADER = 'x-citadelle-time'
export const SIG_HEADER = 'x-citadelle-sig'

// A proxy may encode characters differently, so parameters are sorted and re-encoded.
export function canonical(path: string, params: URLSearchParams): string {
  const sorted = new URLSearchParams([...params].sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1)))
  const query = sorted.toString()
  return query ? `${path}?${query}` : path
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')

// `time` is in seconds.
export async function appSignature(key: string, time: number, address: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${time}\n${address}`)))
}
