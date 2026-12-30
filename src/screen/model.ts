import { useCallback, useMemo } from 'react'
import { defaultTabsFor, settle, shortId, starterFor } from '@core/components/cockpit/scenes'
import { knownOrOld, renamed } from '@core/components/cockpit/widgets'
import { cleanScreens, DENSITIES, innerOf, lookFor, MAX_DISPLAYS, sceneFor, selectTab, type Screen } from '@core/lib/scene'
import { useSettings, type Settings } from '../store'

// Sizes are in CSS pixels. `n` is the number shown when identifying screens.
export interface Monitor {
  n: number
  name: string
  w: number
  h: number
  primary: boolean
  // A USB panel in the PC case, which the system does not see as a monitor.
  usb?: boolean
}

const mainSize = () => ({ w: window.screen.width || 1920, h: window.screen.height || 1080 })

export const screensOf = (stored: Settings['screens']): Screen[] =>
  cleanScreens(stored, knownOrOld, starterFor, mainSize()).map((x) => {
    const room = innerOf(x)
    const fix = (sc: Screen['scene']) => settle({ ...sc, items: sc.items.map(renamed) }, room)
    const baseTabs = x.tabs?.length ? x.tabs : defaultTabsFor(room, DENSITIES.medium)
    const tabs = baseTabs.map((t) => ({ ...t, scene: fix(t.scene) }))
    const active = tabs.find((t) => t.id === x.activeTab) ?? tabs[0]
    return { ...x, scene: active.scene, tabs, activeTab: active.id }
  })

export type PutScreens = (update: (all: Screen[]) => Screen[]) => void

export function useScreens(): [Screen[], PutScreens] {
  const [{ screens }, setSettings] = useSettings()
  const list = useMemo(() => screensOf(screens), [screens])
  const put = useCallback<PutScreens>((update) => setSettings((o) => ({ ...o, screens: update(screensOf(o.screens)) })), [setSettings])
  return [list, put]
}

export const replaceScreen = (all: Screen[], id: string, replace: (screen: Screen) => Screen) => all.map((x) => (x.id === id ? replace(x) : x))

export const patchScreen = (all: Screen[], id: string, patch: Partial<Screen>) => replaceScreen(all, id, (x) => ({ ...x, ...patch }))

export function withTab(screen: Screen, tabId: string): Partial<Screen> {
  const { scene, tabs, activeTab } = selectTab(screen, tabId)
  return { scene, tabs, activeTab }
}

// The overlay covers the primary monitor unless another one is picked.
export const monitorOf = (x: Screen, monitors: Monitor[]) =>
  monitors.find((m) => m.name === x.monitor) ?? (x.kind === 'overlay' && !x.monitor ? monitors.find((m) => m.primary) : undefined)

export function resized(x: Screen, w: number, h: number, monitor: string | null): Screen {
  const room = innerOf({ w, h, look: x.look })
  const fit = (sc: Screen['scene']) => settle(sceneFor(sc, room.w, room.h), room)
  const tabs = x.tabs?.map((t) => ({ ...t, scene: fit(t.scene) }))
  const active = tabs?.find((t) => t.id === x.activeTab) ?? tabs?.[0]
  return { ...x, w, h, monitor, scene: active ? active.scene : fit(x.scene), ...(tabs ? { tabs, activeTab: active?.id } : {}) }
}

export function newDisplay(all: Screen[], monitors: Monitor[], custom?: { w: number; h: number }): Screen | null {
  if (all.filter((x) => x.kind === 'display').length >= MAX_DISPLAYS) return null
  const taken = new Set(all.map((x) => monitorOf(x, monitors)?.name).filter(Boolean))
  const free = monitors.filter((x) => !taken.has(x.name))
  const m = custom ? null : (free.find((x) => x.usb) ?? free[0] ?? null)
  const { w, h } = custom ?? m ?? { w: 1280, h: 720 }
  const look = lookFor('display')
  const tabs = defaultTabsFor(innerOf({ w, h, look }), DENSITIES.medium)
  return { id: shortId(), kind: 'display', monitor: m?.name ?? null, w, h, shown: true, look, scene: tabs[0].scene, tabs, activeTab: tabs[0].id }
}

export function restarted(x: Screen, w: number, h: number, monitor: string | null): Screen {
  const room = innerOf({ w, h, look: x.look })
  const tabs = defaultTabsFor(room, DENSITIES.medium)
  return { ...x, w, h, monitor, scene: tabs[0].scene, tabs, activeTab: tabs[0].id }
}
