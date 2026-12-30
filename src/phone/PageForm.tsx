import { Glyph } from '@core/components/cockpit/glyphs'
import { PAGE_GLYPH, PAGE_NAME } from '@core/components/cockpit/phone-pages'
import { ThemePick } from '@core/components/cockpit/ThemePick'
import { MAX_PAGES, PHONE_KINDS, type PhoneLayout } from '@core/lib/phone'
import type { T } from '../ui'
import type { Pages } from './usePages'

export function PageForm({ t, layout, p, onDone }: { t: T; layout: PhoneLayout; p: Pages; onDone: (what: 'kind' | 'drop' | 'fresh') => void }) {
  const { page } = p
  return (
    <>
      <label className="field">
        <span className="ed-label">{t('Name')}</span>
        <input
          className="input"
          value={page.name ?? ''}
          maxLength={24}
          placeholder={t(PAGE_NAME[page.kind])}
          onChange={(e) => p.setPage({ ...page, name: e.target.value || undefined }, false)}
        />
      </label>
      <div className="ed-field">
        <span className="ed-label">{t('Start again from')}</span>
        <div className="ph-kinds">
          {PHONE_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                p.setPage({ id: page.id, kind: k, name: page.name })
                p.setSel(null)
                onDone('kind')
              }}
            >
              <Glyph name={PAGE_GLYPH[k]} size={16} /> {t(k === 'blank' ? 'Empty page' : PAGE_NAME[k])}
            </button>
          ))}
        </div>
      </div>
      <div className="ed-row">
        <button type="button" className="btn btn--ghost btn--sm" disabled={p.cur === 0} onClick={() => p.shift(-1)}>
          ← {t('Left')}
        </button>
        <button type="button" className="btn btn--ghost btn--sm" disabled={p.cur === layout.pages.length - 1} onClick={() => p.shift(1)}>
          {t('Right')} →
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm ed-danger"
          disabled={layout.pages.length < 2}
          onClick={() => {
            p.drop()
            onDone('drop')
          }}
        >
          <Glyph name="g-trash" size={14} /> {t('Delete the page')}
        </button>
      </div>
      <div className="ed-field">
        <span className="ed-label">{t('Theme for every page')}</span>
        <ThemePick t={t} value={p.scene.skin} onPick={(skin) => p.save({ ...layout, skin })} />
      </div>
      <button
        type="button"
        className="btn btn--ghost"
        disabled={layout.pages.length >= MAX_PAGES}
        onClick={() => {
          p.fresh()
          onDone('fresh')
        }}
      >
        <Glyph name="g-plus" size={16} /> {t('New page')}
      </button>
    </>
  )
}
