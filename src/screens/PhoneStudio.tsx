import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { knownOrOld, type WCtx } from '@core/components/cockpit/widgets'
import { cleanLayout, type PhoneLayout } from '@core/lib/phone'
import { subscribe } from '../events'
import { usePhones, type DevicePages } from '../phones'
import type { T } from '../ui'
import { PageStudio } from './PageStudio'

export function PhoneStudio({ t, c, id, onClose }: { t: T; c: WCtx; id: string; onClose: () => void }) {
  const [status] = usePhones()
  const [kept, setKept] = useState<DevicePages | null>(null)
  const [layout, setLayout] = useState<PhoneLayout | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const unsent = useRef<PhoneLayout | null>(null)

  const flush = (to: string) => {
    clearTimeout(timer.current)
    const next = unsent.current
    unsent.current = null
    if (next) void invoke('phone_put_pages', { id: to, layout: next }).catch(() => {})
  }

  useEffect(() => {
    const take = (k: DevicePages | null) => {
      if (!k || k.id !== id) return
      setKept(k)
      // Unsent changes made here win over an older copy.
      if (!unsent.current) setLayout(cleanLayout(k.layout, knownOrOld))
    }
    void invoke<DevicePages | null>('phone_pages', { id }).then(take)
    const stop = subscribe<DevicePages>('phone-pages', take)
    return () => {
      stop()
      // Closed before the last change was sent.
      flush(id)
    }
  }, [id])

  const put = (next: PhoneLayout) => {
    setLayout(next)
    unsent.current = next
    clearTimeout(timer.current)
    timer.current = setTimeout(() => flush(id), 200)
  }

  const device = status?.devices.find((d) => d.id === id)
  if (!kept || !layout || !device) return null
  const others = status!.devices.filter((d) => d.id !== id)
  return <PageStudio t={t} c={c} device={device} others={others} kept={kept} layout={layout} onLayout={put} onClose={onClose} />
}
