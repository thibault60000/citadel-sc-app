import { Glyph } from '@core/components/cockpit/glyphs'
import { widget, type WidgetId } from '@core/components/cockpit/widgets'
import type { Placed } from '@core/lib/board'
import { ItemOptions } from '../screen/edit/ItemOptions'
import type { T } from '../ui'

export function PickedWidget({
  t,
  it,
  onSet,
  onCopy,
  onRemove,
  onClose,
}: {
  t: T
  it: Placed
  onSet: (patch: Partial<Placed>, undo?: boolean) => void
  onCopy: () => void
  onRemove: () => void
  onClose: () => void
}) {
  const def = widget(it.id as WidgetId)
  return (
    <>
      <header className="ed-card-head">
        <Glyph name={def.glyph} size={18} />
        <strong>{t(def.name)}</strong>
        <button type="button" className="ed-tool ed-tool--sm" onClick={onClose} title={t('Close')} aria-label={t('Close')}>
          <Glyph name="g-close" size={14} />
        </button>
      </header>
      <div className="ed-sheet-body">
        <ItemOptions key={it.key} t={t} it={it} onSet={onSet} />
        <div className="ed-row">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onCopy}>
            <Glyph name="g-copy" size={14} /> {t('Duplicate')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm ed-danger" onClick={onRemove}>
            <Glyph name="g-trash" size={14} /> {t('Remove')}
          </button>
        </div>
      </div>
    </>
  )
}
