import { useEffect, useState } from 'react'
import {
  actionFor,
  answerOf,
  bindFunction,
  BLOCKED_ACTIONS,
  SENSITIVE_ACTIONS,
  SHIP_FUNCTIONS,
  type ActionAnswer,
  type ShipFunction,
} from '../../lib/telemetry'
import type { GlyphName } from './glyphs'
import type { Acts, ShipKey, Telemetry } from './link'

const FUNCTION_KEYS: Record<string, [string, GlyphName]> = {
  gear: ['Gear', 'g-gear'],
  lights: ['Headlights', 'g-lights'],
  nav: ['NAV', 'g-nav'],
  vtol: ['VTOL', 'g-vtol'],
  decoupled: ['Decoupled', 'g-decouple'],
  gsafe: ['G-Safe', 'g-assist'],
  proximity: ['Proximity', 'g-ping'],
  night: ['Night vision', 'g-night'],
  power: ['Ship', 'g-power'],
  engines: ['Thrusters', 'g-engine'],
  shields: ['Shields', 'g-shield'],
  weapons: ['Weapons', 'g-weapon'],
  esp: ['ESP', 'g-esp'],
  hud: ['Advanced HUD', 'g-hud'],
  transform: ['Transformation', 'g-transform'],
  qdrive: ['Quantum', 'g-quantum'],
  limiter: ['Limiter', 'g-speed'],
  gravity: ['Gravity', 'g-gravity'],
  stability: ['Stability', 'g-assist'],
  wind: ['Wind', 'g-air'],
  command: ['Assisted', 'g-hand'],
  core: ['IFCS', 'g-assist'],
  gimbal: ['Gimbals', 'g-gimbal'],
  stagger: ['Staggered fire', 'g-weapon'],
  lag: ['Lag', 'g-crosshair'],
  single: ['Single pip', 'g-crosshair'],
  fading: ['Fading', 'g-crosshair'],
  precision: ['Precision', 'g-crosshair'],
  magnified: ['Magnified', 'g-hud'],
}

interface Pending {
  want: boolean
  since: number
  late?: boolean
}

// A press waits for the stream to show the new state. Every function shows until the game's action list is known.
export function useShipKeys(tel: Telemetry, commands: boolean, sensitive: boolean, list: ShipFunction[] = SHIP_FUNCTIONS): ShipKey[] {
  const [pending, setPending] = useState<Record<string, Pending>>({})
  const v = tel.view
  const available = new Set((tel.catalog?.actions ?? []).map((a) => a.name))
  const fns = list.map((f) => bindFunction(f, available))
  useEffect(() => {
    const now = Date.now()
    let changed = false
    const next: Record<string, Pending> = {}
    for (const [id, p] of Object.entries(pending)) {
      const fn = fns.find((x) => x.id === id)
      if (!fn || fn.read(v) === p.want || now - p.since > 10000) {
        changed = true
        continue
      }
      if (!p.late && now - p.since > 4000) {
        next[id] = { ...p, late: true }
        changed = true
      } else next[id] = p
    }
    if (changed) setPending(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settles the pending presses each time a frame is drawn
  }, [v])
  const live = tel.report?.phase === 'streaming' && v.aboard
  return fns
    .filter((fn) => (!available.size && !fn.find) || [fn.on, fn.off, fn.toggle].some((a) => a && available.has(a)))
    .map((fn) => {
      const read = fn.read(v)
      const p = pending[fn.id]
      const want = !read
      const action = actionFor(fn, want, read, available)
      const allowed = !!action && (!SENSITIVE_ACTIONS.has(action) || sensitive)
      const [label, glyph] = FUNCTION_KEYS[fn.id] ?? [fn.id, 'g-hand']
      return {
        fn,
        label,
        glyph,
        state: read === null ? (v.aboard ? 'unknown' : 'none') : read ? 'on' : 'off',
        pending: !!p && !p.late,
        late: !!p?.late,
        ready: commands && live && allowed && !p,
        press: () => {
          if (!commands || !live || !allowed || !action || p) return
          setPending((o) => ({ ...o, [fn.id]: { want, since: Date.now() } }))
          void tel.trigger(action, { confirmed: SENSITIVE_ACTIONS.has(action) }).then((out) => {
            if (!out.ok)
              setPending((o) => {
                const { [fn.id]: _, ...rest } = o
                return rest
              })
          })
        },
      }
    })
}

export function useActions(tel: Telemetry, commands: boolean, sensitive: boolean): Acts {
  const [answers, setAnswers] = useState<Record<string, { answer: ActionAnswer; at: number }>>({})
  const [, tick] = useState(0)
  const listed = tel.catalog ? new Set(tel.catalog.actions.map((a) => a.name)) : null
  const live = tel.report?.phase === 'streaming'
  const has = (name: string) => !BLOCKED_ACTIONS.has(name) && (!listed || listed.has(name))
  const isSensitive = (name: string) => SENSITIVE_ACTIONS.has(name)
  const can = (name: string) => commands && live && has(name) && (!isSensitive(name) || sensitive)
  const recent = (name: string) => {
    const a = answers[name]
    return a && Date.now() - a.at < 2500 ? a : null
  }
  return {
    has,
    can,
    sensitive: isSensitive,
    send: (name, opts) => {
      if (!can(name)) return
      void tel.trigger(name, { confirmed: isSensitive(name), holdMs: opts?.holdMs }).then((out) => {
        setAnswers((o) => ({ ...o, [name]: { answer: answerOf(out.status), at: Date.now() } }))
        window.setTimeout(() => tick((n) => n + 1), 2600)
      })
    },
    flash: (name) => {
      const a = recent(name)
      return a ? (a.answer === 'ok' ? 'ok' : 'ko') : null
    },
    answer: (name) => recent(name)?.answer ?? null,
  }
}
