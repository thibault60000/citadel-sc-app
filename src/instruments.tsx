import type { ReactNode } from 'react'
import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import { toneVar, type T, type Tone } from './ui'

export { fmt, type Fmt } from '@core/components/cockpit/format'

type Level = 'ink' | 'good' | 'fair' | 'low' | 'bad' | 'off' | 'none'
const LEVEL_TONE: Record<Level, string> = {
  ink: 'var(--ink)',
  good: 'var(--green)',
  fair: 'var(--ink-2)',
  low: 'var(--amber)',
  bad: 'var(--red)',
  off: 'var(--ink-3)',
  none: 'var(--line-2)',
}
// For values where more is better (health, fuel).
function levelOf(ratio: number | null | undefined): Level {
  if (ratio === null || ratio === undefined) return 'none'
  if (ratio >= 0.25) return 'ink'
  return ratio >= 0.1 ? 'low' : 'bad'
}

export function Panel({
  glyph,
  title,
  aside,
  tone = 'ink',
  stale,
  className,
  children,
}: {
  glyph: GlyphName
  title: string
  aside?: ReactNode
  tone?: Tone
  stale?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`pn${stale ? ' pn--stale' : ''}${className ? ` ${className}` : ''}`} style={{ '--tone': toneVar(tone) }}>
      <header className="pn-head">
        <span className="pn-mark">
          <Glyph name={glyph} size={15} />
        </span>
        <h2 className="pn-title">{title}</h2>
        {aside !== undefined && <div className="pn-aside">{aside}</div>}
      </header>
      <div className="pn-body">{children}</div>
    </section>
  )
}

function Meter({ ratio, level, label }: { ratio: number | null | undefined; level?: Level; label?: string }) {
  const r = ratio === null || ratio === undefined ? null : Math.max(0, Math.min(1, ratio))
  const lv = level ?? levelOf(r)
  return (
    <span
      className="meter"
      role={r === null ? undefined : 'meter'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={r === null ? undefined : Math.round(r * 100)}
      aria-label={label}
      style={{ '--fill': r === null ? 0 : r, '--lv': LEVEL_TONE[lv] }}
    >
      <span className="meter-fill" />
    </span>
  )
}

export function Reading({
  glyph,
  label,
  value,
  unit,
  hint,
  ratio,
  level,
  dim,
}: {
  glyph: GlyphName
  label: string
  value: ReactNode
  unit?: string
  hint?: ReactNode
  ratio?: number | null
  level?: Level
  dim?: boolean
}) {
  const lv = level ?? (ratio !== undefined ? levelOf(ratio) : undefined)
  return (
    <div className={`rd${dim ? ' rd--dim' : ''}`} style={lv ? { '--lv': LEVEL_TONE[lv] } : undefined}>
      <span className="rd-glyph">
        <Glyph name={glyph} size={16} />
      </span>
      <span className="rd-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      {ratio !== undefined && <Meter ratio={ratio} level={lv} label={label} />}
      <span className="rd-value">
        {value}
        {unit && <small>{unit}</small>}
      </span>
    </div>
  )
}

export function Figure({ label, value, unit, glyph, level }: { label: string; value: ReactNode; unit?: string; glyph?: GlyphName; level?: Level }) {
  return (
    <div className="fig" style={level ? { '--lv': LEVEL_TONE[level] } : undefined}>
      <span className="fig-label">
        {glyph && <Glyph name={glyph} size={13} />}
        {label}
      </span>
      <strong className="fig-value">
        {value}
        {unit && <small>{unit}</small>}
      </strong>
    </div>
  )
}

export type StepState = 'ok' | 'wait' | 'ko' | 'todo' | 'skip'

const STEP_MARK: Record<StepState, string> = { ok: '✓', wait: '…', ko: '✕', todo: '○', skip: '–' }

export function Step({ state, title, children, action }: { state: StepState; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <li className={`step step--${state}`}>
      <span className="step-mark" aria-hidden="true">
        {STEP_MARK[state]}
      </span>
      <div className="step-main">
        <strong>{title}</strong>
        {children && <div className="step-text">{children}</div>}
      </div>
      {action && <div className="step-action">{action}</div>}
    </li>
  )
}

export function Age({ at, now, t }: { at: number | null; now: number; t: T }) {
  if (!at) return null
  const s = Math.round((now - at) / 1000)
  if (s < 3) return null
  return <span className="age">{s < 120 ? t('{n} s ago', { n: s }) : t('{n} min ago', { n: Math.round(s / 60) })}</span>
}
