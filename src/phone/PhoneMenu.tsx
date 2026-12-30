import { Glyph } from '@core/components/cockpit/glyphs'
import { MAX_PAGES, type PhoneLayout } from '@core/lib/phone'
import { APP_NAME } from '../store'
import { Switch, type T } from '../ui'
import type { PhoneState } from './link'
import { Sheet } from './Sheet'

const setFullscreen = (on: boolean) => (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {})

export function PhoneMenu({
  t,
  hello,
  layout,
  commands,
  onLayout,
  onClose,
  onEdit,
  onAddPage,
}: {
  t: T
  hello: NonNullable<PhoneState['hello']>
  layout: PhoneLayout
  commands: boolean
  onLayout: (layout: PhoneLayout) => void
  onClose: () => void
  onEdit: () => void
  onAddPage: () => void
}) {
  return (
    <Sheet t={t} title={APP_NAME} glyph="g-phone" onClose={onClose}>
      <button type="button" className="btn" onClick={onEdit}>
        <Glyph name="g-mode" size={16} /> {t('Edit this page')}
      </button>
      <button type="button" className="btn btn--ghost" disabled={layout.pages.length >= MAX_PAGES} onClick={onAddPage}>
        <Glyph name="g-plus" size={16} /> {t('New page')}
      </button>
      <Switch
        on={layout.follow}
        onChange={(follow) => onLayout({ ...layout, follow })}
        label={t('Follow what I do')}
        hint={t('Flight, combat, trades or on foot: the right page opens by itself.')}
      />
      <Switch
        on={layout.awake}
        onChange={(awake) => onLayout({ ...layout, awake })}
        label={t('Keep the screen on')}
        hint={t('If it still turns off, set a longer screen timeout in the phone’s settings.')}
      />
      {document.fullscreenEnabled && (
        <Switch on={!!document.fullscreenElement} onChange={(on) => void setFullscreen(on).then(onClose)} label={t('Full screen')} />
      )}
      <p className="muted small">
        {commands
          ? t('The ship’s keys work from here. Ejecting and cutting the engines stay on the PC.')
          : t('The ship’s keys are off from here: turn them on on the PC, Screens page.')}
      </p>
      <p className="muted small">
        {hello.name} · {APP_NAME} {hello.version}
      </p>
    </Sheet>
  )
}
