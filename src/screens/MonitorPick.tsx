import { Glyph } from '@core/components/cockpit/glyphs'
import type { Screen } from '@core/lib/scene'
import { monitorOf, type Monitor } from '../screen/model'
import { Tag, type T } from '../ui'
import { identifyMonitors } from './screenWindows'

const FREE = 'free'

export function MonitorPick({
  t,
  screen,
  screens,
  monitors,
  onFocus,
  onPick,
}: {
  t: T
  screen: Screen
  screens: Screen[]
  monitors: Monitor[]
  onFocus?: () => void
  onPick: (m: Monitor | null) => void
}) {
  const mine = monitorOf(screen, monitors)
  const taken = new Set(screens.filter((x) => x.id !== screen.id).map((x) => monitorOf(x, monitors)?.name))
  const unplugged = screen.monitor && !mine
  return (
    <label className="field scrs-where">
      <span className="label">
        {t('Monitor')} {unplugged && <Tag state="danger">{t('Unplugged')}</Tag>}
      </span>
      <select
        value={mine?.name ?? (screen.monitor || FREE)}
        onFocus={onFocus}
        onChange={(e) => onPick(monitors.find((m) => m.name === e.target.value) ?? null)}
      >
        {monitors.map((m) => (
          <option key={m.name} value={m.name} disabled={taken.has(m.name)}>
            {m.usb ? '' : `${m.n} · `}
            {m.name} · {m.w} × {m.h}
            {m.primary ? ` · ${t('main')}` : ''}
          </option>
        ))}
        {unplugged && <option value={screen.monitor!}>{screen.monitor}</option>}
        {screen.kind === 'display' && (
          <option value={FREE}>
            {t('Free window')} · {screen.w} × {screen.h}
          </option>
        )}
      </select>
    </label>
  )
}

export function IdentifyButton({ t }: { t: T }) {
  return (
    <button className="btn btn--ghost btn--sm" onClick={identifyMonitors} title={t('Shows a big number on each screen for 3 seconds.')}>
      <Glyph name="g-hud" size={15} /> {t('Identify screens')}
    </button>
  )
}
