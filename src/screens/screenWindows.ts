import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { Screen } from '@core/lib/scene'
import { subscribe } from '../events'
import { monitorOf, patchScreen, resized, screensOf, useScreens, type Monitor } from '../screen/model'
import { useSettings } from '../store'

export const openDisplay = (x: Screen) => void invoke('display_open', { id: x.id, monitor: x.monitor, w: x.w, h: x.h }).catch(() => {})
export const closeDisplay = (id: string) => void invoke('display_close', { id }).catch(() => {})
export const identifyMonitors = () => void invoke('monitors_identify').catch(() => {})

export function useMonitors() {
  const [list, setList] = useState<Monitor[] | null>(null)
  const load = () =>
    void invoke<Monitor[]>('monitors')
      .then((r) => setList(r ?? []))
      .catch(() => setList([]))
  useEffect(load, [])
  return [list, load] as const
}

// Runs for the whole session: fits the screens to their monitor, reopens the shown ones and marks those closed by hand
// as hidden.
export function useScreenWindows() {
  const [s, setS] = useSettings()
  const [screens] = useScreens()
  const [monitors] = useMonitors()
  const overlay = screens[0]

  useEffect(() => {
    if (!monitors) return
    setS((o) => {
      const next = screensOf(o.screens).map((x) => {
        const m = monitorOf(x, monitors)
        return m && (m.w !== x.w || m.h !== x.h) ? resized(x, m.w, m.h, x.monitor) : x
      })
      return JSON.stringify(next) === JSON.stringify(o.screens) ? o : { ...o, screens: next }
    })
    screensOf(s.screens)
      .filter((x) => x.kind === 'display' && x.shown)
      .forEach(openDisplay)
    return subscribe<string>('display-closed', (id) => setS((o) => ({ ...o, screens: patchScreen(screensOf(o.screens), id, { shown: false }) })))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Once, when the monitors are known.
  }, [monitors])

  useEffect(() => {
    void invoke('overlay_enable', { on: overlay.shown, monitor: overlay.monitor }).catch(() => {})
  }, [overlay.shown, overlay.monitor])
}
