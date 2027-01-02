import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { subscribe } from './events'
import { Tag, type State, type T } from './ui'
import './styles/panel.css'

interface PanelStatus {
  state: '' | 'absent' | 'busy' | 'ready' | 'live' | 'error'
  detail: string
  w: number
  h: number
  // Some panels are mounted upside down.
  turned: boolean
  fps: number
}

export function usePanel(on: boolean): PanelStatus | null {
  const [status, setStatus] = useState<PanelStatus | null>(null)
  useEffect(() => {
    if (!on) return
    void invoke<PanelStatus>('panel_status')
      .then(setStatus)
      .catch(() => {})
    return subscribe<PanelStatus>('panel-status', setStatus)
  }, [on])
  return status
}

const STATE_TAG: Partial<Record<PanelStatus['state'], [State, string]>> = {
  absent: ['danger', 'Unplugged'],
  busy: ['danger', 'In use by another program'],
  ready: ['plain', 'Ready'],
  live: ['live', 'Connected'],
  error: ['danger', 'Not responding'],
}

export function PanelState({ t, status }: { t: T; status: PanelStatus | null }) {
  const tag = status && STATE_TAG[status.state]
  if (!tag) return null
  const [state, word] = tag
  return (
    <div className="pnl-state">
      <Tag state={state}>{t(word)}</Tag>
      {status.state === 'busy' && <span className="muted small">{t('Close TRCC, AIDA64 or any other program using it.')}</span>}
      {status.state === 'live' && <span className="muted small mono">{t('{n} pictures per second', { n: status.fps })}</span>}
      {status.state === 'error' && <span className="muted small mono">{status.detail}</span>}
    </div>
  )
}

// Loading screens and reconnections interrupt the stream: only a longer silence counts as asleep.
export function useAsleep(streaming: boolean): boolean {
  const [asleep, setAsleep] = useState(!streaming)
  useEffect(() => {
    const id = setTimeout(() => setAsleep(!streaming), streaming ? 0 : 8000)
    return () => clearTimeout(id)
  }, [streaming])
  return asleep
}
