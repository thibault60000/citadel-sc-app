import { useEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { LANG_INFO } from '@core/i18n/languages'
import type { Party } from '@core/lib/party'
import type { TelemetryView } from '@core/lib/telemetry'
import { CockpitAudio, createWarningTracker, DEFAULT_VOICE_PREFS, evaluateWarnings } from '@core/lib/warnings'
import { subscribe } from '../events'
import { useSettings } from '../store'
import type { T } from '../ui'

// Expanded, the overlay takes the mouse. Folded, clicks go through to the game.
export function useOverlayState(on: boolean) {
  const [s] = useSettings()
  const [expanded, setExpanded] = useState(false)
  const [hotkeyOn, setHotkeyOn] = useState(false)
  useEffect(() => {
    if (!on) return
    void invoke<boolean>('overlay_state').then(setExpanded)
    const stopState = subscribe<boolean>('overlay-state', setExpanded)
    void invoke<boolean>('hotkey_active').then(setHotkeyOn)
    // The hub registers the hotkey after this window is up, then says so.
    const stopHotkey = subscribe<boolean>('hotkey-state', setHotkeyOn)
    return () => {
      stopState()
      stopHotkey()
    }
  }, [on, s.hotkey])
  return { expanded, hotkey: hotkeyOn ? s.hotkey : null }
}

// The overlay window always exists, so it is the one that hands these settings to the native side.
export function useNativeOptions(on: boolean) {
  const [{ keybinds, channel, hideCapture, cockpitLock }] = useSettings()
  useEffect(() => {
    if (!on) return
    void invoke('keys_configure', { enabled: !!keybinds, channel: channel ?? '' }).catch(() => {})
    void invoke('window_hide_capture', { hide: !!hideCapture }).catch(() => {})
    void invoke('cockpit_lock', { locked: !!cockpitLock }).catch(() => {})
  }, [on, keybinds, channel, hideCapture, cockpitLock])
}

// Only the overlay plays alerts, so several windows never repeat them.
export function useAudioAlerts(on: boolean, view: TelemetryView, party: Party | null, t: T) {
  const [{ telemetry, voice, lang }] = useSettings()
  const tracker = useRef(createWarningTracker())
  const audio = useRef(new CockpitAudio())
  const prefs = useMemo(() => ({ ...DEFAULT_VOICE_PREFS, ...voice }), [voice])
  useEffect(() => {
    if (!on || !telemetry || !prefs.enabled) return
    const active = evaluateWarnings(view, party, tracker.current, prefs)
    audio.current.tick(active, { t, locale: LANG_INFO[lang].intl }, prefs)
  }, [on, telemetry, view, party, prefs, lang, t])
}
