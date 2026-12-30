// The game sends about 17 frames a second: they are merged as they come and drawn four times a second at most.
import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { DEMO_SCHEMA, demoActions, demoFrame, demoTrigger } from '@core/components/cockpit/demo'
import type { TelemetryCfg, SchemaInfo, Report, Diagnosis, Catalog, Outcome, LogEntry, MomentSeen, Telemetry } from '@core/components/cockpit/link'
import { emptyState, merge, moments, view, type Stamped, type TelemetryState, type TelemetryView } from '@core/lib/telemetry'
import { subscribe } from './events'

export type { Diagnosis, Phase, Report, Telemetry, TelemetryCfg } from '@core/components/cockpit/link'

const MAX_TIMELINE = 30
const DRAW_MS = 250

interface TelemetryOptions {
  enabled: boolean
  commands: boolean
  sensitive: boolean
  // Read-only window (overlay, displays): the hub configures the Rust side.
  passive?: boolean
  // Uses made-up frames and actions instead of the game.
  demo?: boolean
  channel?: string
  // host:port of a game on another PC.
  remote?: string
}

// Two frames every 110 ms, the rate at which the game's reach the window.
function playDemo(onReport: (report: Report) => void, onFrames: (batch: Stamped[]) => void): () => void {
  const started = Date.now()
  let seq = 0
  const report = (): Report => ({
    phase: 'streaming',
    detail: 'demo',
    address: 'demo',
    schema: DEMO_SCHEMA,
    frames: seq,
    unknownFields: 0,
    decodeErrors: 0,
    lastFrameAt: Date.now(),
    since: started,
    recording: null,
  })
  onReport(report())
  const timer = setInterval(() => {
    const at = Date.now()
    onFrames([0, 1].map(() => ({ at, frame: demoFrame(seq++, (at - started) / 1000) })))
    if (seq % 18 === 0) onReport(report())
  }, 110)
  return () => clearInterval(timer)
}

function followGame(onReport: (report: Report) => void, onFrames: (batch: Stamped[]) => void): () => void {
  void invoke<Report>('telemetry_report')
    .then((report) => report && onReport(report))
    .catch(() => {})
  const stopStatus = subscribe('telemetry-status', onReport)
  const stopFrames = subscribe('telemetry-frames', onFrames)
  return () => {
    stopStatus()
    stopFrames()
  }
}

export function useTelemetry({ enabled, commands, sensitive, passive = false, demo = false, channel = '', remote = '' }: TelemetryOptions): Telemetry {
  const [report, setReport] = useState<Report | null>(null)
  const state = useRef<TelemetryState>(emptyState())
  const last = useRef<Stamped | null>(null)
  const dirty = useRef(false)
  const [drawn, setDrawn] = useState<{ view: TelemetryView; state: TelemetryState; at: number }>(() => ({
    view: view(state.current, Date.now()),
    state: state.current,
    at: Date.now(),
  }))
  const [timeline, setTimeline] = useState<MomentSeen[]>([])
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [log, setLog] = useState<LogEntry[]>([])
  const [rate, setRate] = useState(0)
  const counted = useRef<{ at: number; frames: number }>({ at: Date.now(), frames: 0 })
  const drawnAt = useRef(0)
  const lastEventAt = useRef(0)

  useEffect(() => {
    if (!passive) void invoke('telemetry_configure', { enabled: enabled && !demo, sensitive, channel, remote: remote.trim() || null }).catch(() => {})
  }, [enabled, sensitive, passive, demo, channel, remote])

  useEffect(() => {
    state.current = emptyState()
    last.current = null
    dirty.current = true
    const take = (batch: Stamped[]) => {
      if (!batch.length) return
      state.current = merge(state.current, batch)
      last.current = batch[batch.length - 1]
      dirty.current = true
    }
    const stop = demo ? playDemo(setReport, take) : followGame(setReport, take)
    let prev: TelemetryView | null = null
    const timer = setInterval(() => {
      const now = Date.now()
      const s = state.current
      // Without new frames, redraw once a second so that ages and stale states keep up.
      if (!dirty.current && now - drawnAt.current < 1000) return
      dirty.current = false
      drawnAt.current = now
      const v = view(s, now)
      const seen = moments(prev, v).map((kind): MomentSeen => ({ kind, at: now }))
      const events = s.events.filter((e) => e.at > lastEventAt.current).map((e): MomentSeen => ({ kind: 'event', event: e.type, at: e.at }))
      if (s.events.length) lastEventAt.current = Math.max(lastEventAt.current, ...s.events.map((e) => e.at))
      if (seen.length || events.length) setTimeline((t) => [...events, ...seen, ...t].slice(0, MAX_TIMELINE))
      prev = v
      setDrawn({ view: v, state: s, at: now })
      const c = counted.current
      if (now - c.at >= 2000) {
        setRate(((s.frames - c.frames) * 1000) / (now - c.at))
        counted.current = { at: now, frames: s.frames }
      }
    }, DRAW_MS)
    return () => {
      clearInterval(timer)
      stop()
    }
  }, [demo])

  const streaming = report?.phase === 'streaming'
  // The game rejects some of the actions it lists, such as axes: disable them until the next list.
  const refuse = useCallback((name: string) => setCatalog((c) => (c && !c.refused?.includes(name) ? { ...c, refused: [...(c.refused ?? []), name] } : c)), [])
  const refreshCatalog = useCallback(async () => {
    if (demo) return setCatalog({ actions: demoActions(), at: Date.now(), build: DEMO_SCHEMA.build })
    try {
      // Passive windows reuse the list the hub asked for.
      setCatalog(await invoke<Catalog>('telemetry_actions', { refresh: !passive }))
    } catch {
      setCatalog(null)
    }
  }, [passive, demo])
  // The list depends on the game build, so it is requested once the stream is open.
  useEffect(() => {
    if (streaming && commands) void refreshCatalog()
  }, [streaming, commands, refreshCatalog])

  const trigger = useCallback(
    async (name: string, opts?: { confirmed?: boolean; holdMs?: number }) => {
      if (demo) {
        const out = demoTrigger(name)
        if (out.status === 'TRIGGER_GAME_ACTION_STATUS_FILTERED') refuse(name)
        setLog((l) => [{ at: Date.now(), name, source: 'demo', ...out }, ...l].slice(0, 60))
        return out
      }
      const out = await invoke<Outcome>('telemetry_trigger', { name, holdMs: opts?.holdMs ?? null, confirmed: !!opts?.confirmed }).catch(
        (e: unknown): Outcome => ({ ok: false, status: 'ERROR', message: String(e) }),
      )
      if (out.status === 'TRIGGER_GAME_ACTION_STATUS_FILTERED') refuse(name)
      void invoke<LogEntry[]>('telemetry_log')
        .then(setLog)
        .catch(() => {})
      return out
    },
    [demo, refuse],
  )

  return {
    report,
    view: drawn.view,
    state: drawn.state,
    rate,
    timeline,
    catalog,
    log,
    last: last.current,
    refreshCatalog,
    trigger,
    retry: () => void invoke('telemetry_retry').catch(() => {}),
    demo,
  }
}

export const diagnose = (dir: string) => invoke<Diagnosis>('telemetry_diagnose', { dir })
export const setTelemetryCfg = (dir: string, cfg: TelemetryCfg) => invoke<void>('telemetry_set_cfg', { dir, cfg })
export const record = (on: boolean) => invoke<string | null>('telemetry_record', { on })
export const loadSchemaFile = (path: string | null, build: string | null) => invoke<SchemaInfo>('telemetry_schema', { path, build })

// The passphrase stays on the Rust side: it is never written to the settings nor sent to other devices.
export interface PassphraseInfo {
  set: boolean
  // The first and last two characters only.
  preview: string | null
  length: number
}
export type PassphraseError = 'empty' | 'too-long' | 'characters'
export const PASSPHRASE_MAX = 128
export const passphraseInfo = () => invoke<PassphraseInfo>('telemetry_passphrase')
export const setPassphrase = (value: string | null) => invoke<PassphraseInfo>('telemetry_set_passphrase', { value })

export { useActions, useShipKeys } from '@core/components/cockpit/keys'
