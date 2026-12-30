import { useRef } from 'react'
import { METRICS, metric } from '@core/components/cockpit/metrics'
import { whenOf } from '@core/components/cockpit/widgets'
import { ACCENTS, WHENS, type Accent, type Gauge, type Look, type Placed, type When } from '@core/lib/board'
import { Switch, type T } from '../../ui'
import { Choice, Color, Range } from './controls'

const ACCENT_NAME: Record<Accent, string> = { auto: 'Auto', cyan: 'Blue', amber: 'Yellow', green: 'Green', red: 'Red', violet: 'Violet', ink: 'White' }
const AS_NAME: Record<Gauge['as'], string> = { number: 'Figure', bar: 'Bar', ring: 'Ring', spark: 'Curve' }
const WHEN_NAME: Record<When, string> = { always: 'Always', ship: 'In a ship', ground: 'Ground', foot: 'On foot' }
const METRIC_GROUP: Record<string, string> = { ship: 'Ship', perso: 'Character', pc: 'PC and network' }

export function ItemOptions({ t, it, onSet }: { t: T; it: Placed; onSet: (p: Partial<Placed>, undo?: boolean) => void }) {
  const last = useRef(0)
  const look = it.look ?? {}
  // A burst of slider changes is a single undo step.
  const setLook = (p: Partial<Look>) => {
    const now = Date.now()
    onSet({ look: { ...look, ...p } }, now - last.current > 800)
    last.current = now
  }
  const g = it.gauge
  const m = g ? metric(g.metric) : null
  const k = m?.ratio ? 100 : 1
  const setGauge = (p: Partial<Gauge>) => onSet({ gauge: { ...(g ?? { metric: 'speed', as: 'number' }), ...p } })
  const thr = (x: number | null | undefined) => (x === null || x === undefined ? '' : String(Math.round(x * k * 100) / 100))

  return (
    <>
      {it.id === 'value' && m && g && (
        <>
          <label className="ed-field">
            <span className="ed-label">{t('What it shows')}</span>
            <select
              value={g.metric}
              onChange={(e) => {
                const nm = metric(e.target.value)
                setGauge({ metric: nm.id, warn: nm.warn ?? null, alert: nm.alert ?? null, high: !!nm.high })
              }}
            >
              {Object.entries(METRIC_GROUP).map(([grp, name]) => (
                <optgroup key={grp} label={t(name)}>
                  {METRICS.filter((x) => x.group === grp).map((x) => (
                    <option key={x.id} value={x.id}>
                      {t(x.name)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <Choice
            label={t('Drawing')}
            value={g.as}
            items={(['number', 'bar', 'ring', 'spark'] as const).map((a) => [a, t(AS_NAME[a])])}
            onChange={(as) => setGauge({ as })}
          />
          <div className="ed-field">
            <span className="ed-label">{t('Alert')}</span>
            <div className="ed-row">
              <label className="ed-num is-warn">
                <span>{t('Orange')}</span>
                <input
                  type="number"
                  value={thr(g.warn ?? m.warn)}
                  onChange={(e) => setGauge({ warn: e.target.value === '' ? null : Number(e.target.value) / k })}
                />
              </label>
              <label className="ed-num is-alert">
                <span>{t('Red')}</span>
                <input
                  type="number"
                  value={thr(g.alert ?? m.alert)}
                  onChange={(e) => setGauge({ alert: e.target.value === '' ? null : Number(e.target.value) / k })}
                />
              </label>
              <span className="ed-unit">{m.ratio ? '%' : m.unit}</span>
            </div>
            <Choice
              value={(g.high ?? m.high) ? 'up' : 'down'}
              items={[
                ['down', t('when it drops')],
                ['up', t('when it rises')],
              ]}
              onChange={(v) => setGauge({ high: v === 'up' })}
            />
          </div>
        </>
      )}
      <Choice label={t('Shows')} value={whenOf(it)} items={WHENS.map((x) => [x, t(WHEN_NAME[x])])} onChange={(when) => onSet({ when })} />
      <div className="ed-field">
        <span className="ed-label">{t('Colour')}</span>
        <div className="ed-swatches" role="radiogroup" aria-label={t('Colour')}>
          {ACCENTS.map((a) => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={!look.color && (look.accent ?? 'auto') === a}
              className={`ed-swatch ed-swatch--${a}`}
              title={t(ACCENT_NAME[a])}
              aria-label={t(ACCENT_NAME[a])}
              onClick={() => setLook({ accent: a === 'auto' ? undefined : a, color: undefined })}
            />
          ))}
          <label
            className={`ed-swatch ed-swatch--pick${look.color ? ' is-set' : ''}`}
            title={t('Another colour')}
            style={look.color ? { '--pick': look.color } : undefined}
          >
            <input type="color" aria-label={t('Another colour')} value={look.color ?? '#4fb3e0'} onChange={(e) => setLook({ color: e.target.value })} />
          </label>
        </div>
      </div>
      <label className="ed-field">
        <span className="ed-label">{t('Custom title')}</span>
        <input
          type="text"
          maxLength={40}
          value={look.label ?? ''}
          placeholder={t('Default name')}
          onChange={(e) => setLook({ label: e.target.value || undefined })}
        />
      </label>
      <Color t={t} label={t('Background')} value={look.bg} fallback="#0b141d" onChange={(v) => setLook({ bg: v })} onReset={() => setLook({ bg: undefined })} />
      <Range label={t('Background opacity')} value={look.fill ?? 100} min={0} max={100} step={5} unit=" %" onChange={(n) => setLook({ fill: n })} />
      <Switch on={look.frame ?? true} onChange={(v) => setLook({ frame: v })} label={t('Frame & border')} />
      <Switch on={look.title ?? true} onChange={(v) => setLook({ title: v })} label={t('Widget title')} />
      <Switch on={look.buttons ?? true} onChange={(v) => setLook({ buttons: v })} label={t('Buttons & controls')} />
      <Switch on={!!look.compact} onChange={(v) => setLook({ compact: v || undefined })} label={t('Compact mode')} />
      <Switch on={look.fx ?? true} onChange={(v) => setLook({ fx: v })} label={t('Animations & effects')} />
      {(it.id === 'shipHolo' || it.id === 'bodyHolo') && <Switch on={look.spin ?? true} onChange={(v) => setLook({ spin: v })} label={t('Slow spin')} />}
    </>
  )
}
