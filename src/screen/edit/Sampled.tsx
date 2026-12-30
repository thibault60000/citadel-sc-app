import { useState, type ReactNode } from 'react'
import type { WCtx } from '@core/components/cockpit/widgets'
import { demoParty } from '@core/lib/party'
import { useShipKeys, useTelemetry } from '../../telemetry'

export function Sampled({ c, children }: { c: WCtx; children: (c: WCtx) => ReactNode }) {
  const tel = useTelemetry({ enabled: true, commands: false, sensitive: false, passive: true, demo: true })
  const keys = useShipKeys(tel, false, false)
  const [party] = useState(() => demoParty(Date.now()))
  return children({ ...c, v: tel.view, keys, tel, party, commands: false })
}
