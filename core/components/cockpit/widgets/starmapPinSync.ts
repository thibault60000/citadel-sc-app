import type { MapMarkerPin } from './starmap3d'

// React renders the pins when the list changes. In between, they are moved directly in the DOM at every frame.
export function createPinSync(container: HTMLDivElement | null, onPins: (pins: MapMarkerPin[]) => void) {
  let lastPinStruct = ''
  const pinNodeCache = new Map<string, HTMLElement>()

  const reset = () => {
    lastPinStruct = ''
    pinNodeCache.clear()
  }

  const sync = (allPins: MapMarkerPin[], w: number) => {
    const structKey = allPins.map((p) => `${p.id}|${p.label}|${p.sub ?? ''}`).join(';')
    if (structKey !== lastPinStruct) {
      lastPinStruct = structKey
      pinNodeCache.clear()
      onPins(allPins)
      return
    }
    if (!container) return
    if (pinNodeCache.size === 0) {
      for (const child of container.children) {
        const el = child as HTMLElement
        if (el.dataset.pinId) pinNodeCache.set(el.dataset.pinId, el)
      }
    }
    const maxPins = w < 340 ? 9 : w < 560 ? 18 : 44
    const minDist = w < 460 ? 44 : 32
    const sorted = [...allPins].sort((a, b) => b.priority - a.priority)
    const kept: MapMarkerPin[] = []
    const visibleIds = new Set<string>()
    for (const p of sorted) {
      if (kept.length >= maxPins) break
      if (p.priority < 14 && kept.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < minDist)) continue
      kept.push(p)
      visibleIds.add(p.id)
      const el = pinNodeCache.get(p.id)
      if (el) {
        el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-50%)`
        el.style.visibility = 'visible'
        el.classList.toggle('is-dim', p.dim)
      }
    }
    for (const [id, el] of pinNodeCache) {
      if (!visibleIds.has(id)) el.style.visibility = 'hidden'
    }
  }

  return { reset, sync }
}
