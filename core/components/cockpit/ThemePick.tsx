import type { Skin } from '../../lib/board'
import { Bar, Dial } from './dials'
import type { T } from './format'
import { THEMES } from './themes'

export function ThemePick({ t, value, onPick }: { t: T; value: Skin | null; onPick: (id: Skin) => void }) {
  return (
    <div className="thm" role="radiogroup" aria-label={t('Theme')}>
      {THEMES.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={value === x.id} className="thm-card" title={t(x.hint)} onClick={() => onPick(x.id)}>
          <span
            className={`thm-shot bd-grid bd-grid--${x.id}`}
            style={{ background: `linear-gradient(160deg, ${x.ground[0]}, ${x.ground[1]})` }}
            aria-hidden="true"
          >
            <span className="bd-item tint-1" style={{ '--mark': 'var(--blue)' }}>
              <span className="thm-dial">
                <Dial ratio={0.62} value="214" />
              </span>
              <span className="thm-bars">
                <Bar ratio={0.8} value="80" />
                <Bar ratio={0.18} value="18" />
              </span>
            </span>
          </span>
          <b>{t(x.name)}</b>
        </button>
      ))}
    </div>
  )
}
