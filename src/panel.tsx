import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { subscribe } from './events'
import { Icon, Tag, type State, type T } from './ui'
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

export function Standby({ loc, name, w, h, k }: { loc: string; name: string; w: number; h: number; k: number }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const time = now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
  const date = now.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="pnl-rest" style={{ width: w * k, height: h * k, fontSize: h * k }}>
      <div className="pnl-brand">
        <Icon name="i-logo" size={Math.round(h * k * 0.24)} />
        <strong>{name}</strong>
      </div>
      <time className="pnl-time">{time}</time>
      <div className="pnl-date">
        <span>{date}</span>
        <i style={{ '--s': now.getSeconds() / 59 }} />
      </div>
    </div>
  )
}
