import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import type { Size } from '@core/components/cockpit/scenes'
import { subscribe } from './events'

export interface Device {
  id: string
  name: string
  seen: number
  connected: boolean
  // The browser sources of a streaming program.
  obs?: boolean
}

export interface Status {
  enabled: boolean
  running: boolean
  port: number
  commands: boolean
  devices: Device[]
  // This computer's addresses, likeliest first. `qr` is set while a pairing code is pending.
  addresses: { ip: string; qr: string | null }[]
  code: string | null
  until: number | null
  error: string | null
}

export interface DevicePages {
  id: string
  layout: unknown
  // Room for the pages in portrait and in landscape, null until the device was held that way.
  tall: Size | null
  wide: Size | null
}

export type Ask = (cmd: string, args?: Record<string, unknown>) => void

export function usePhones() {
  const [status, setStatus] = useState<Status | null>(null)
  const ask: Ask = (cmd, args) =>
    void invoke<Status>(cmd, args)
      .then((next) => next && setStatus(next))
      .catch(() => {})
  useEffect(() => {
    ask('phones_status')
    return subscribe<Status>('phones', setStatus)
  }, [])
  return [status, ask] as const
}
