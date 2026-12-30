import { Glyph } from '@core/components/cockpit/glyphs'
import type { Device } from '../phones'
import { Tag, type T } from '../ui'

export function StudioHeader({
  t,
  device,
  others,
  canUndo,
  onUndo,
  onCopy,
  onClose,
}: {
  t: T
  device: Device
  others: Device[]
  canUndo: boolean
  onUndo: () => void
  onCopy: (deviceId: string) => void
  onClose: () => void
}) {
  return (
    <header className="phe-head">
      <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
        ← {t('Screens')}
      </button>
      <strong className="scrs-name">{device.name}</strong>
      {device.connected ? <Tag state="ok">{t('Live on the device')}</Tag> : <Tag>{t('It gets these pages when it connects')}</Tag>}
      <div className="grow" />
      {others.length > 0 && (
        <select className="phe-copy" value="" onChange={(e) => onCopy(e.target.value)} aria-label={t('Copy the pages of…')}>
          <option value="" disabled>
            {t('Copy the pages of…')}
          </option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      )}
      <button type="button" className="btn btn--ghost btn--sm" disabled={!canUndo} onClick={onUndo}>
        <Glyph name="g-undo" size={15} /> {t('Cancel')}
      </button>
      <button type="button" className="btn btn--sm" onClick={onClose}>
        {t('Done')}
      </button>
    </header>
  )
}
