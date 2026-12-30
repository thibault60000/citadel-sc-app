import { useEffect, useMemo, useRef, useState } from 'react'
import { emptyState, merge, view, type TelemetryState, type TelemetryView } from '../../lib/telemetry'
import { DEMO_SCHEMA, demoActions, demoFrame, demoTrigger, type DemoOpts } from './demo'
import type { Catalog, Report, Telemetry } from './link'

const DRAW_MS = 250

// `t0` is the starting point in the scenario, in seconds.
export function useSample(t0 = 0, paused = false, opts?: DemoOpts): Telemetry {
  const ground = !!opts?.ground
  const foot = !!opts?.foot
  const loc = opts?.loc ?? null
  const seed = () => {
    const at = Date.now()
    const s = merge(emptyState(), [{ at, frame: demoFrame(0, t0, { ground, foot, loc }) }])
    return { view: view(s, at), state: s }
  }
  const state = useRef<TelemetryState>(emptyState())
  const [drawn, setDrawn] = useState<{ view: TelemetryView; state: TelemetryState }>(seed)
  const [catalog] = useState<Catalog>(() => ({ actions: demoActions(), at: 0, build: DEMO_SCHEMA.build }))
  const [report, setReport] = useState<Report | null>(null)

  useEffect(() => {
    if (paused) return
    state.current = emptyState()
    const started = Date.now() - t0 * 1000
    let seq = 0
    const status = (): Report => ({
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
    setReport(status())
    const tick = () => {
      const at = Date.now()
      state.current = merge(
        state.current,
        [0, 1, 2, 3].map(() => ({ at, frame: demoFrame(seq++, (at - started) / 1000, { ground, foot, loc }) })),
      )
      setDrawn({ view: view(state.current, at), state: state.current })
    }
    tick()
    const timer = setInterval(tick, DRAW_MS)
    return () => clearInterval(timer)
  }, [t0, paused, ground, foot, loc])

  return useMemo(
    (): Telemetry => ({
      report,
      view: drawn.view,
      state: drawn.state,
      rate: 17,
      timeline: [],
      catalog,
      log: [],
      last: null,
      refreshCatalog: async () => {},
      trigger: async (name) => demoTrigger(name),
      retry: () => {},
      demo: true,
    }),
    [report, drawn, catalog],
  )
}
