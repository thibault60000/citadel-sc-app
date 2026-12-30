import type { ReactNode } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import type { T } from '../../ui'

export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  onChange: (n: number) => void
}) {
  return (
    <label className="ed-range">
      <span>
        {label}
        <b>
          {value}
          {unit}
        </b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

export function Choice<K extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label?: string
  value: K | null
  items: [K, ReactNode][]
  onChange: (k: K) => void
}) {
  return (
    <div className="ed-field">
      {label && <span className="ed-label">{label}</span>}
      <div className="ed-seg" role="group" aria-label={label}>
        {items.map(([k, name]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Color({
  t,
  label,
  value,
  fallback,
  onChange,
  onReset,
}: {
  t: T
  label: string
  value?: string
  fallback: string
  onChange: (v: string) => void
  onReset?: () => void
}) {
  return (
    <div className="ed-color">
      <span className="ed-label">{label}</span>
      <input type="color" aria-label={label} value={value ?? fallback} onChange={(e) => onChange(e.target.value)} />
      <span className="mono small">{value ?? t('Default')}</span>
      {onReset && value && (
        <button type="button" className="ed-tool ed-tool--sm" title={t('Default')} aria-label={t('Default')} onClick={onReset}>
          <Glyph name="g-close" size={12} />
        </button>
      )}
    </div>
  )
}
