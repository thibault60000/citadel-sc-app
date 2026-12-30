import { useEffect, useRef, useState } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'

const HOLD_MS = 1000
const CORNERS = ['nw', 'ne', 'sw', 'se'] as const

// Displays have no keyboard or toolbar: holding a corner for a second opens the editor.
export function HoldCorners({ label, onHold }: { label: string; onHold: () => void }) {
  const [held, setHeld] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stop = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setHeld(null)
  }
  useEffect(() => stop, [])
  return (
    <>
      {CORNERS.map((at) => (
        <button
          key={at}
          type="button"
          className={`dsp-hold dsp-hold--${at}${held === at ? ' is-held' : ''}`}
          style={{ '--hold': `${HOLD_MS}ms` }}
          aria-label={label}
          title={label}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            setHeld(at)
            timer.current = setTimeout(() => {
              stop()
              onHold()
            }, HOLD_MS)
          }}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            onHold()
          }}
        >
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="16" pathLength={100} />
          </svg>
          <Glyph name="g-mode" size={14} />
        </button>
      ))}
    </>
  )
}
