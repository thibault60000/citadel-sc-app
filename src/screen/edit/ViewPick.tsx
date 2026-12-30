import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import { VIEWS, type View } from '@core/components/cockpit/scenes'
import type { T } from '../../ui'

export const VIEW_NAME: Record<View, string> = { all: 'All', ship: 'In a ship', ground: 'Ground', foot: 'On foot' }
export const VIEW_GLYPH: Record<View, GlyphName> = { all: 'g-screen', ship: 'g-hull', ground: 'g-ground', foot: 'g-person' }

export function ViewPick({ t, view, onView }: { t: T; view: View; onView: (v: View) => void }) {
  return (
    <div className="ed-views" role="group" aria-label={t('View to arrange')}>
      {VIEWS.map((v) => (
        <button key={v} type="button" aria-pressed={v === view} onClick={() => onView(v)} title={t(VIEW_NAME[v])} aria-label={t(VIEW_NAME[v])}>
          <Glyph name={VIEW_GLYPH[v]} size={16} />
          <span>{t(VIEW_NAME[v])}</span>
        </button>
      ))}
    </div>
  )
}
