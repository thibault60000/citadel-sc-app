import { useEffect, useRef, useState } from 'react'
import type { GlyphName } from '../glyphs'
import { Glyph } from '../glyphs'
import { getStage, loadThree, type Stage } from './engine'
import type { QuantumInput } from './materials'
import { bodyModel, shipModel, type LoadShip } from './models'
import type { PilotGearInput } from './pilotLoader'
import { holoView, type Colors, type HoloView } from './views'

interface HoloProps {
  kind: 'ship' | 'body'
  health: number | null
  faces: number[] | null
  hit: boolean
  spin: boolean
  wounds?: number[]
  quantum?: QuantumInput | null
  topDown?: boolean
  alarm?: boolean
  gear?: PilotGearInput | null
  load?: LoadShip
  body?: string
  cls?: string | null
  model?: string | null
  glyph: GlyphName
}

const CALM = [0, 0, 0, 0, 0, 0]

function colorsOf(el: HTMLElement): Colors {
  const css = getComputedStyle(el)
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  return { mark: get('--mark', '#4fd8ff'), warn: get('--amber', '#ffa53d'), alert: get('--red', '#ff5a5f') }
}

export function Holo(p: HoloProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<{ v: HoloView; stage: Stage; of: string } | null>(null)
  const dragX = useRef<number | null>(null)
  const [state, setState] = useState<'wait' | 'on' | 'none'>('wait')
  const latest = useRef(p)
  latest.current = p

  const push = () => {
    const h = view.current
    const el = canvas.current
    if (!h || !el) return
    const x = latest.current
    h.v.set({
      health: x.health,
      faces: x.faces,
      hit: x.hit,
      spin: x.spin,
      wounds: x.wounds ?? CALM,
      quantum: x.quantum ?? null,
      topDown: !!x.topDown,
      alarm: !!x.alarm,
      gear: x.gear ?? null,
      colors: colorsOf(el),
    })
    h.stage.wake()
  }

  const drop = () => {
    const h = view.current
    view.current = null
    if (!h) return
    h.stage.remove(h.v)
    h.v.dispose()
  }
  useEffect(() => drop, [])

  // A ship already shown stays when only its site address arrives.
  const of = p.kind === 'body' ? (p.body ?? '') : (p.cls ?? p.model ?? '')
  useEffect(() => {
    if (view.current?.of === of) return
    let gone = false
    setState('wait')
    void (async () => {
      const { load, body, cls, model } = latest.current
      const [stage, mods, shape] = await Promise.all([
        getStage(),
        loadThree().catch(() => null),
        p.kind === 'body' ? (body ? bodyModel(body) : null) : load && of ? shipModel(load, cls ?? null, model ?? null) : null,
      ])
      const el = canvas.current
      if (gone || !el) return
      drop()
      if (!stage || !mods || !shape) return setState('none')
      const v = holoView(mods, el, p.kind, shape, stage.env)
      view.current = { v, stage, of }
      stage.add(v)
      push()
      setState('on')
    })()
    return () => {
      gone = true
    }
  }, [p.kind, of, p.model])

  // No dependencies: the accent is read from the CSS, which can change without a prop.
  useEffect(push)

  return (
    <div
      className={`holo is-${state}`}
      onPointerDown={(e) => {
        if (p.topDown || e.button !== 0) return
        dragX.current = e.clientX
        const onMove = (ev: PointerEvent) => {
          if (dragX.current === null || !view.current) return
          if (ev.buttons === 0) return stop()
          const dx = ev.clientX - dragX.current
          dragX.current = ev.clientX
          view.current.v.drag(dx)
          view.current.stage.wake()
        }
        const stop = () => {
          dragX.current = null
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', stop)
          window.removeEventListener('pointercancel', stop)
          window.removeEventListener('blur', stop)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', stop)
        window.addEventListener('pointercancel', stop)
        window.addEventListener('blur', stop)
      }}
    >
      <canvas ref={canvas} className="holo-canvas" aria-hidden="true" />
      {state === 'wait' && <span className="holo-spin" aria-hidden="true" />}
      {state === 'none' && (
        <div className="wd-idle holo-none">
          <Glyph name={p.glyph} className="dk-ico" />
        </div>
      )}
    </div>
  )
}
