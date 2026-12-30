import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import { activeTabOf, tabsOf, type Screen, type TabAuto } from '@core/lib/scene'
import type { T } from '../ui'

export const AUTO_LABEL: Record<TabAuto, string> = { ship: 'Auto: Ship', ground: 'Auto: Ground', foot: 'Auto: On foot' }
export const AUTO_GLYPH: Record<TabAuto, GlyphName> = { ship: 'g-hull', ground: 'g-ground', foot: 'g-person' }

export function LiveTabBar({
  t,
  screen,
  variant = 'inline',
  onSelect,
  onEdit,
}: {
  t: T
  screen: Screen
  variant?: 'inline' | 'float'
  onSelect: (tabId: string) => void
  onEdit?: () => void
}) {
  const tabs = tabsOf(screen)
  if (tabs.length < 2 && !onEdit) return null
  const active = activeTabOf(screen).id
  return (
    <div className={`tab-live tab-live--${variant}`} role="tablist" aria-label={t('Screen tabs')}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          className={`tab-pill${tab.id === active ? ' is-on' : ''}`}
          onClick={() => onSelect(tab.id)}
          title={tab.auto ? `${t(tab.name)} · ${t(AUTO_LABEL[tab.auto])}` : t(tab.name)}
        >
          {tab.auto && <Glyph name={AUTO_GLYPH[tab.auto]} size={12} />}
          <span>{t(tab.name)}</span>
        </button>
      ))}
      {onEdit && (
        <button type="button" className="tab-pill tab-pill--edit" onClick={onEdit} title={t('Edit this screen')} aria-label={t('Edit this screen')}>
          <Glyph name="g-mode" size={12} />
        </button>
      )}
    </div>
  )
}
