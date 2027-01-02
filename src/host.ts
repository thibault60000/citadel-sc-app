import { useMemo } from 'react'
import { invoke } from '@tauri-apps/api/core'
import bodyUrl from '@assets/body.glb?url'
import type { Host } from '@core/components/cockpit/widgets/types'
import type { ShipFunction } from '@core/lib/telemetry'
import { siteBytes, siteSocial } from './api'
import { cachedModel, keepModel } from './holo/cache'
import { OBS, PHONE } from './phone/link'
import { editSession } from './session'
import { useSettings } from './store'
import { useActions, useShipKeys, type Telemetry } from './telemetry'

// Bundled models: lowercase class name to file name.
let carried: Promise<Record<string, string>> | null = null
const carriedIndex = () =>
  (carried ??= fetch('/ships/index.json')
    .then((r): Promise<Record<string, string>> | Record<string, string> => (r.ok ? r.json() : {}))
    .catch((): Record<string, string> => ({})))

async function carriedBytes(cls: string | null): Promise<ArrayBuffer | null> {
  const file = cls ? (await carriedIndex())[cls.toLowerCase()] : undefined
  if (!file) return null
  const r = await fetch(`/ships/${file}.glb`)
  return r.ok ? r.arrayBuffer() : null
}

async function shipBytes(site: string, cls: string | null, path: string | null): Promise<ArrayBuffer | null> {
  const own = await carriedBytes(cls)
  if (own) return own
  if (!path) return null
  const key = `${site}${path}`
  const kept = await cachedModel(key)
  if (kept) return kept
  try {
    const bytes = await siteBytes(site, path)
    void keepModel(key, bytes.slice(0))
    return bytes
  } catch {
    return null
  }
}

function useKeys(tel: Telemetry, commands: boolean, list: ShipFunction[]) {
  const [s] = useSettings()
  return useShipKeys(tel, commands, s.commands && s.sensitive, list)
}

function useActs(tel: Telemetry, commands: boolean) {
  const [s] = useSettings()
  return useActions(tel, commands, s.commands && s.sensitive)
}

interface KeyResult {
  ok: boolean
  message: string
}
const sendKey = (cmd: string, args?: Record<string, unknown>) =>
  invoke<KeyResult>(cmd, args).catch((): KeyResult => ({ ok: false, message: 'Command unavailable' }))

const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  )

export function useHost(): Host {
  const [s] = useSettings()
  const site = s.site
  const external = !!s.telemetryHost
  return useMemo(
    () => ({
      useShipKeys: useKeys,
      useActions: useActs,
      external,
      shipBytes: (cls, path) => shipBytes(site, cls, path),
      bodyUrl,
      site,
      socialPost: (payload) => siteSocial(site, payload),
      warnPrefs: { lowFly: !!s.voice?.lowFly, rrrCheck: s.voice?.rrrCheck !== false },
      ...(OBS ? {} : { sessionEdit: editSession }),
      // Copying and key presses only make sense on the PC that runs the game.
      ...(PHONE
        ? {}
        : {
            copy,
            pressKey: (action: string) => sendKey('keys_press', { action, custom: null }),
            sendShowLocation: () => sendKey('keys_showlocation'),
            parseCoords: (text: string) => invoke<[number, number, number] | null>('parse_coords', { text }).catch(() => null),
          }),
    }),
    [site, external, s.voice?.lowFly, s.voice?.rrrCheck],
  )
}
