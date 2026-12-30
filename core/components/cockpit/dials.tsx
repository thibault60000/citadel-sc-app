// Each drawing fills its box and sizes its text in units of that box.
import { useRef, useState, type ReactNode } from 'react'
import { HOLD_MS } from '../../lib/telemetry'
import { Glyph, type GlyphName } from './glyphs'

export type Lv = 'ink' | 'good' | 'warn' | 'alert' | 'info' | 'off'
export const LV: Record<Lv, string> = {
  ink: 'var(--ink)',
  good: 'var(--green)',
  warn: 'var(--amber)',
  alert: 'var(--red)',
  info: 'var(--blue)',
  off: 'var(--ink-3)',
}

// For values where more is better, such as fuel.
export const lvOf = (r: number | null | undefined, warn = 0.25, alert = 0.1): Lv =>
  r === null || r === undefined ? 'off' : r < alert ? 'alert' : r < warn ? 'warn' : 'ink'
// For values where more is worse, such as radiation.
export const lvOfBad = (r: number | null | undefined, warn: number, alert: number): Lv =>
  r === null || r === undefined ? 'off' : r >= alert ? 'alert' : r >= warn ? 'warn' : 'ink'

const clamp = (x: number) => Math.max(0, Math.min(1, x))

// Sized by its length, so the longest figure the game can send still fits.
export function Num({ value, unit }: { value: string; unit?: string }) {
  return (
    <span className="dk-num" style={{ '--len': Math.max(3, value.length + (unit ? unit.length * 0.45 : 0)) }}>
      <strong>{value}</strong>
      {unit && <small>{unit}</small>}
    </span>
  )
}

// 270° arc from the bottom left. Its graduations are dashes along the same path.
const RING = 'M24.6 95.4A50 50 0 1 1 95.4 95.4'

export function Dial({
  ratio,
  lv = 'ink',
  glyph,
  value,
  unit,
  mark,
  flash,
}: {
  ratio: number | null
  lv?: Lv
  glyph?: GlyphName
  value: string
  unit?: string
  mark?: number | null
  flash?: boolean
}) {
  const r = 50
  const c = 2 * Math.PI * r
  const arc = c * 0.75
  const fill = ratio === null ? 0 : clamp(ratio) * arc
  const at = (x: number, k: number) => {
    const a = ((135 + 270 * clamp(x)) * Math.PI) / 180
    return [60 + r * k * Math.cos(a), 60 + r * k * Math.sin(a)]
  }
  return (
    <div className="dk-box">
      <div className={`dk-dial${flash ? ' is-flash' : ''}`} style={{ '--lv': LV[lv] }}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle className="dk-dial-track" cx="60" cy="60" r={r} strokeDasharray={`${arc} ${c}`} transform="rotate(135 60 60)" />
          <circle className="dk-dial-fill" cx="60" cy="60" r={r} strokeDasharray={`${fill} ${c}`} transform="rotate(135 60 60)" />
          <path className="dk-dial-ticks" d={RING} pathLength={270.6} />
          <path className="dk-dial-ticks is-big" d={RING} pathLength={271.4} />
          {mark !== null && mark !== undefined && (
            <line className="dk-dial-mark" x1={at(mark, 1.12)[0]} y1={at(mark, 1.12)[1]} x2={at(mark, 0.82)[0]} y2={at(mark, 0.82)[1]} />
          )}
          <g className="dk-dial-needle" style={{ transform: `rotate(${-135 + 270 * (ratio === null ? 0 : clamp(ratio))}deg)` }}>
            <path d="M58.4 72 59 17l1-5 1 5 .6 55z" />
            <circle cx="60" cy="60" r="6" />
          </g>
        </svg>
        <span className="dk-dial-in">
          {glyph && <Glyph name={glyph} className="dk-ico" />}
          <Num value={value} unit={unit} />
        </span>
      </div>
    </div>
  )
}

export function Bar({
  ratio,
  lv,
  glyph,
  mark,
  value,
  unit,
}: {
  ratio: number | null
  lv?: Lv
  glyph?: GlyphName
  mark?: ReactNode
  value: string
  unit?: string
}) {
  const l = lv ?? lvOf(ratio)
  return (
    <div className="dk-bar" style={{ '--lv': LV[l], '--fill': ratio === null ? 0 : clamp(ratio) }}>
      {glyph ? <Glyph name={glyph} className="dk-ico" /> : mark !== undefined ? <b className="dk-mark">{mark}</b> : null}
      <span className="dk-bar-track">
        <i />
      </span>
      <Num value={value} unit={unit} />
    </div>
  )
}

// With `center`, zero sits in the middle.
export function Column({
  ratio,
  lv,
  glyph,
  value,
  unit,
  center,
}: {
  ratio: number | null
  lv?: Lv
  glyph?: GlyphName
  value: string
  unit?: string
  center?: boolean
}) {
  const l = lv ?? (center ? 'info' : lvOf(ratio) === 'ink' ? 'info' : lvOf(ratio))
  const k = ratio === null ? 0 : center ? Math.max(-1, Math.min(1, ratio)) : clamp(ratio)
  return (
    <div className={`dk-col${center ? ' dk-col--center' : ''}${k < 0 ? ' is-down' : ''}`} style={{ '--lv': LV[l], '--fill': Math.abs(k) }}>
      <Num value={value} unit={unit} />
      <span className="dk-col-track" role="meter" aria-valuenow={ratio === null ? undefined : Math.round(k * 100)}>
        <i />
      </span>
      {glyph && <Glyph name={glyph} className="dk-ico" />}
    </div>
  )
}

export function Stat({ glyph, value, unit, lv = 'ink', blink }: { glyph?: GlyphName; value: string; unit?: string; lv?: Lv; blink?: boolean }) {
  return (
    <div className={`dk-stat${blink ? ' is-blink' : ''}`} style={{ '--lv': LV[lv] }}>
      {glyph && <Glyph name={glyph} className="dk-ico" />}
      <Num value={value} unit={unit} />
    </div>
  )
}

export function Pulse({ bpm }: { bpm: number }) {
  const beat = 'M0 30h22l4-8 4 8h6l3 12 5-38 5 34 3-8h18'
  const period = bpm > 0 ? 60 / bpm : 0
  return (
    <span className="dk-pulse" aria-hidden="true" data-clip="">
      <svg viewBox="0 0 140 50" preserveAspectRatio="none">
        <g className={period ? 'dk-pulse-run' : undefined} style={{ animationDuration: `${period}s` }}>
          <path d={`${beat}M70 30h22l4-8 4 8h6l3 12 5-38 5 34 3-8h18M140 30h22l4-8 4 8h6l3 12 5-38 5 34 3-8h18`} />
        </g>
      </svg>
    </span>
  )
}

export type TileState = 'on' | 'off' | 'warn' | 'alert' | 'info' | 'none'
const TILE_LV: Record<TileState, Lv> = { on: 'good', off: 'off', warn: 'warn', alert: 'alert', info: 'info', none: 'off' }

// With `hold`, the press only counts once held. `late` means the game never showed the change.
export function Tile({
  glyph,
  code,
  label,
  state,
  onPress,
  hold,
  pending,
  late,
  flash,
  disabled,
  title,
  blink,
}: {
  glyph?: GlyphName
  code?: string
  label?: string
  state: TileState
  onPress?: () => void
  hold?: boolean
  pending?: boolean
  late?: boolean
  flash?: 'ok' | 'ko' | null
  disabled?: boolean
  title?: string
  blink?: boolean
}) {
  const [held, setHeld] = useState(false)
  const timer = useRef<number | null>(null)
  const cls = [
    'dk-tile',
    `dk-tile--${state}`,
    onPress && 'dk-tile--act',
    hold && 'dk-tile--hold',
    pending && 'dk-tile--pending',
    late && 'dk-tile--late',
    held && 'dk-tile--held',
    flash && `dk-tile--${flash}`,
    blink && 'dk-tile--blink',
    label && 'has-label',
  ]
    .filter(Boolean)
    .join(' ')
  const style = { '--lv': LV[TILE_LV[state]], '--hold': `${HOLD_MS}ms` }
  const inner = (
    <>
      <i className="dk-led" aria-hidden="true" />
      {glyph ? <Glyph name={glyph} className="dk-ico" /> : <b className="dk-code">{code}</b>}
      {label && <span className="dk-tile-label">{label}</span>}
    </>
  )
  if (!onPress)
    return (
      <div className={cls} style={style} title={title ?? label}>
        {inner}
      </div>
    )
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    setHeld(false)
  }
  return (
    <button
      type="button"
      className={cls}
      style={style}
      title={title ?? label}
      aria-label={label ?? title}
      disabled={disabled}
      aria-pressed={state === 'on'}
      onClick={() => !hold && onPress()}
      onPointerDown={() => {
        if (!hold || disabled) return
        setHeld(true)
        timer.current = window.setTimeout(() => {
          setHeld(false)
          onPress()
        }, HOLD_MS)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
    >
      {inner}
    </button>
  )
}
