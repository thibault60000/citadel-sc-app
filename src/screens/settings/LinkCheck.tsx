import { useEffect, useMemo, useState } from 'react'
import type { Channel } from '../../api'
import { Diagnostic } from '../../cockpit/Diagnostic'
import { fmt } from '../../instruments'
import { useSettings } from '../../store'
import { diagnose, type Diagnosis, type Telemetry } from '../../telemetry'
import type { T } from '../../ui'

export function LinkCheck({ t, tel, channel }: { t: T; tel: Telemetry; channel: Channel | null }) {
  const [s, setS] = useSettings()
  const f = useMemo(() => fmt(s.lang), [s.lang])
  const [diag, setDiag] = useState<Diagnosis | null>(null)
  const phase = tel.report?.phase ?? (s.telemetry ? 'checking' : 'disabled')
  const check = () =>
    void diagnose(s.channel)
      .then(setDiag)
      .catch(() => setDiag(null))
  // Retries alternate between checking and unavailable: treating them as one state avoids reading Game.log again every
  // few seconds.
  const diagPhase = phase === 'checking' ? 'unavailable' : phase
  useEffect(check, [s.channel, diagPhase])
  return (
    <Diagnostic t={t} f={f} tel={tel} phase={phase} diag={diag} channel={channel} onCheck={check} onEnable={() => setS((o) => ({ ...o, telemetry: true }))} />
  )
}
