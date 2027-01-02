import type { Channel } from './api'

export const mainChannel = (list: Channel[]) => list.find((c) => c.name === 'LIVE') ?? list[0]

// The saved folder can be gone: the launcher removes a PTU once it closes. Null when the saved one still stands.
export function replacementFor(saved: Channel | null, found: Channel[]): Channel | null {
  if (!found.length || (saved && (saved.has_log || found.some((c) => c.dir === saved.dir)))) return null
  return mainChannel(found)
}
