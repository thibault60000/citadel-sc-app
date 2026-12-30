import { useEffect, type ReactNode } from 'react'
import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import type { T } from '../ui'

export function Sheet({ t, title, glyph, onClose, children }: { t: T; title: string; glyph: GlyphName; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="ph-sheet-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="ph-sheet" role="dialog" aria-label={title}>
        <header className="ed-card-head">
          <Glyph name={glyph} size={18} />
          <strong>{title}</strong>
          <button type="button" className="ed-tool" onClick={onClose} aria-label={t('Close')}>
            <Glyph name="g-close" size={18} />
          </button>
        </header>
        <div className="ph-sheet-body">{children}</div>
      </aside>
    </div>
  )
}
