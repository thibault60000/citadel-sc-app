import type { Scene, Screen, ScreenTab, TabAuto } from './scene'

export const MAX_TABS = 12

export const tabsOf = (s: Screen): ScreenTab[] => (s.tabs?.length ? s.tabs : [{ id: 'main', name: 'Main', scene: s.scene }])

export const activeTabOf = (s: Screen): ScreenTab => {
  const list = tabsOf(s)
  return list.find((t) => t.id === s.activeTab) ?? list[0]
}

export function withTabScene(s: Screen, scene: Scene): Screen {
  if (!s.tabs?.length) return { ...s, scene }
  const cur = activeTabOf(s).id
  return { ...s, scene, activeTab: cur, tabs: s.tabs.map((t) => (t.id === cur ? { ...t, scene } : t)) }
}

export function selectTab(s: Screen, tabId: string): Screen {
  const list = tabsOf(s)
  const hit = list.find((t) => t.id === tabId)
  if (!hit) return s
  return { ...s, tabs: list, activeTab: hit.id, scene: hit.scene }
}

export function addTab(s: Screen, name: string, scene: Scene, auto?: TabAuto, tabId?: string): Screen {
  const list = tabsOf(s)
  if (list.length >= MAX_TABS) return s
  const base = tabId && /^[a-z0-9]{1,24}$/.test(tabId) ? tabId : `t${Math.random().toString(36).slice(2, 9)}`
  const tid = list.some((t) => t.id === base) ? `${base.slice(0, 20)}${list.length}` : base
  const cleanName = name.trim().slice(0, 28) || `Tab ${list.length + 1}`
  const next: ScreenTab = { id: tid, name: cleanName, scene, ...(auto ? { auto } : {}) }
  return { ...s, tabs: [...list, next], activeTab: tid, scene }
}

export function renameTab(s: Screen, tabId: string, name: string): Screen {
  const cleanName = name.trim().slice(0, 28)
  if (!cleanName) return s
  const list = tabsOf(s)
  if (!list.some((t) => t.id === tabId)) return s
  return { ...s, tabs: list.map((t) => (t.id === tabId ? { ...t, name: cleanName } : t)), activeTab: activeTabOf(s).id }
}

export function setTabAuto(s: Screen, tabId: string, auto?: TabAuto): Screen {
  const list = tabsOf(s)
  if (!list.some((t) => t.id === tabId)) return s
  return {
    ...s,
    tabs: list.map((t) => {
      if (t.id !== tabId) return auto && t.auto === auto ? { id: t.id, name: t.name, scene: t.scene } : t
      return auto ? { ...t, auto } : { id: t.id, name: t.name, scene: t.scene }
    }),
    activeTab: activeTabOf(s).id,
  }
}

export function removeTab(s: Screen, tabId: string): Screen {
  const list = tabsOf(s)
  if (list.length <= 1) return s
  const idx = list.findIndex((t) => t.id === tabId)
  if (idx < 0) return s
  const next = list.filter((t) => t.id !== tabId)
  const curId = activeTabOf(s).id
  const pick = curId === tabId ? (next[Math.min(idx, next.length - 1)] ?? next[0]) : (next.find((t) => t.id === curId) ?? next[0])
  return { ...s, tabs: next, activeTab: pick.id, scene: pick.scene }
}
