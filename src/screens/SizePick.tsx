import { useEffect, useState } from 'react'
import { SCREEN_PRESETS, type ScreenSizePreset } from '@core/lib/scene'
import type { T } from '../ui'

const MIN = { w: 320, h: 240 }
const MAX = 7680

const PRESET_GROUPS: [ScreenSizePreset['group'], string][] = [
  ['monitors', 'Monitors & 16:9 Windows'],
  ['strips', 'Touch strips & USB Case'],
  ['tablets', 'Tablets, Mini-screens & Square'],
  ['portrait', 'Portrait & Mobile'],
]

export function SizePick({ t, w, h, onPick }: { t: T; w: number; h: number; onPick: (w: number, h: number) => void }) {
  const [width, setWidth] = useState(String(w))
  const [height, setHeight] = useState(String(h))
  useEffect(() => {
    setWidth(String(w))
    setHeight(String(h))
  }, [w, h])
  const match = SCREEN_PRESETS.find((p) => p.w === w && p.h === h)?.id ?? 'custom'
  const applyCustom = () => {
    const nw = Math.max(MIN.w, Math.min(MAX, Math.round(Number(width) || w)))
    const nh = Math.max(MIN.h, Math.min(MAX, Math.round(Number(height) || h)))
    if (nw !== w || nh !== h) onPick(nw, nh)
  }
  return (
    <div className="scrs-size">
      <label className="field scrs-where">
        <span className="label">{t('Predefined size (windowed, not fullscreen)')}</span>
        <select
          value={match}
          onChange={(e) => {
            const p = SCREEN_PRESETS.find((x) => x.id === e.target.value)
            if (p) onPick(p.w, p.h)
          }}
        >
          {PRESET_GROUPS.map(([group, name]) => (
            <optgroup key={group} label={t(name)}>
              {SCREEN_PRESETS.filter((p) => p.group === group).map((p) => (
                <option key={p.id} value={p.id}>
                  {t(p.name)} · {p.w} × {p.h}
                </option>
              ))}
            </optgroup>
          ))}
          {match === 'custom' && (
            <option value="custom">
              {t('Custom size')} · {w} × {h}
            </option>
          )}
        </select>
      </label>
      <div className="scrs-wh">
        <label className="field">
          <span className="label">{t('Width')}</span>
          <input
            type="number"
            min={MIN.w}
            max={MAX}
            value={width}
            onChange={(e) => setWidth(e.target.value)}
            onBlur={applyCustom}
            onKeyDown={(e) => e.key === 'Enter' && applyCustom()}
          />
        </label>
        <span className="scrs-x">×</span>
        <label className="field">
          <span className="label">{t('Height')}</span>
          <input
            type="number"
            min={MIN.h}
            max={MAX}
            value={height}
            onChange={(e) => setHeight(e.target.value)}
            onBlur={applyCustom}
            onKeyDown={(e) => e.key === 'Enter' && applyCustom()}
          />
        </label>
        <button type="button" className="btn btn--ghost btn--sm" onClick={applyCustom}>
          {t('Apply')}
        </button>
      </div>
    </div>
  )
}
