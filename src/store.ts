// Settings live in a file written by the Rust side and are mirrored in localStorage, which the windows share. The
// webview flushes localStorage minutes late, so on its own it loses changes when the PC shuts down.
import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { translate, type Vars } from '@core/i18n'
import { isLang, type Lang } from '@core/i18n/languages'
import type { ArrivalPrefs } from '@core/lib/arrival'
import type { SavedScene, Screen } from '@core/lib/scene'
import type { AlertPrefs } from '@core/lib/warnings'
import { subscribe } from './events'
import { LAYOUT_VERSION, migrateSettings } from './settings-migration'

export interface Settings {
  lang: Lang
  site: string
  // For example C:\…\StarCitizen\LIVE
  channel: string
  hotkey: string
  telemetry: boolean
  commands: boolean
  sensitive: boolean
  // host:port when the game runs on another PC.
  telemetryHost?: string
  // As stored: read it through screensOf.
  screens?: Screen[]
  sceneSaves?: SavedScene[]
  // As stored: read it through arrivalPrefs.
  arrival?: Partial<ArrivalPrefs>
  keybinds?: boolean
  // Windows only: hides the overlay and the displays from screen capture.
  hideCapture?: boolean
  // Windows only: keeps the cursor on the primary monitor.
  cockpitLock?: boolean
  voice?: Partial<AlertPrefs>
  social?: boolean
  // The time, date and group on the screens while in the main menu. On unless false.
  menuClock?: boolean
  onboarded?: boolean
  layoutVersion?: number
  // The Stats tab was offered once to those who already had tabs.
  statsTab?: boolean
}

const browserLang = (): Lang => {
  const l = navigator.language.slice(0, 2)
  return isLang(l) ? l : 'en'
}

export const APP_NAME = 'Citadel MFD'

const DEFAULT_SETTINGS: Settings = {
  lang: browserLang(),
  site: 'https://www.citadelsc.com',
  channel: '',
  hotkey: 'Alt+Shift+C',
  telemetry: true,
  commands: false,
  sensitive: false,
  layoutVersion: LAYOUT_VERSION,
  statsTab: true,
}

const SETTINGS_KEY = 'cit.settings'

export function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return raw ? { ...DEFAULT_SETTINGS, ...migrateSettings(JSON.parse(raw)) } : DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

// The USB panel's window runs in its own WebView2 profile, so it does not share localStorage with the others.
const ownProfile = (() => {
  try {
    return getCurrentWebviewWindow().label.startsWith('panel-')
  } catch {
    return false
  }
})()

interface Stored {
  key: string
  value: string
  apart: boolean
}

const listeners = new Set<() => void>()

function writeSettings(settings: Settings) {
  const value = JSON.stringify(settings)
  try {
    localStorage.setItem(SETTINGS_KEY, value)
  } catch {
    // Storage full or blocked.
  }
  void invoke('store_write', { key: SETTINGS_KEY, value }).catch(() => {})
  listeners.forEach((refresh) => refresh())
  // Storage events between webviews are unreliable, so the other windows are told through a Tauri event.
  void emit('stored', { key: SETTINGS_KEY, value, apart: ownProfile } satisfies Stored).catch(() => {})
}

// The file wins over localStorage, which may be stale. Older versions had no file: their settings are copied into it,
// and the site data they cached in localStorage is dropped.
export async function hydrate() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith('cit.cache.') || key === 'cit.tracked') localStorage.removeItem(key)
    const files = await invoke<Record<string, string>>('store_read')
    if (files[SETTINGS_KEY]) {
      localStorage.setItem(SETTINGS_KEY, files[SETTINGS_KEY])
      return
    }
    const older = localStorage.getItem(SETTINGS_KEY)
    if (older) await invoke('store_write', { key: SETTINGS_KEY, value: older })
  } catch {
    // No native side (browser preview) or folder not writable: localStorage is enough.
  }
}

type Update<T> = T | ((old: T) => T)

export function useSettings(): [Settings, (update: Update<Settings>) => void] {
  const [settings, setSettings] = useState(readSettings)
  useEffect(() => {
    const refresh = () => setSettings(readSettings())
    const onStorage = (e: StorageEvent) => e.key === SETTINGS_KEY && refresh()
    listeners.add(refresh)
    window.addEventListener('storage', onStorage)
    const unsubscribe = subscribe<Stored>('stored', (stored) => {
      if (stored.key !== SETTINGS_KEY) return
      if (stored.apart !== ownProfile) localStorage.setItem(SETTINGS_KEY, stored.value)
      refresh()
    })
    return () => {
      listeners.delete(refresh)
      window.removeEventListener('storage', onStorage)
      unsubscribe()
    }
  }, [])
  const update = useCallback((next: Update<Settings>) => writeSettings(typeof next === 'function' ? next(readSettings()) : next), [])
  return [settings, update]
}

export function useT() {
  const [{ lang }] = useSettings()
  return useCallback((text: string, vars?: Vars) => translate(lang, text, vars), [lang])
}

export async function cacheGet<T>(name: string): Promise<T | null> {
  try {
    const raw = await invoke<string | null>('cache_read', { name })
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function cacheSet(name: string, value: unknown) {
  void invoke('cache_write', { name, value: JSON.stringify(value) }).catch(() => {})
}
