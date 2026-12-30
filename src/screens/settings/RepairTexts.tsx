import { useState } from 'react'
import { repairTexts } from '../../api'
import type { T } from '../../ui'

// A translation older than the game shows raw keys after an update.
export function RepairTexts({ t, dir }: { t: T; dir: string }) {
  const [state, setState] = useState<'idle' | 'sure' | 'busy' | 'clean' | 'done' | 'failed'>('idle')
  const [error, setError] = useState('')
  const run = () => {
    setState('busy')
    repairTexts(dir)
      .then((r) => setState(r.folders.length || r.cfg ? 'done' : 'clean'))
      .catch((e: unknown) => {
        setError(String(e))
        setState('failed')
      })
  }
  return (
    <div className="field">
      <span className="label">{t('Repair translations')}</span>
      <small className="muted">
        {t(
          'Broken texts in game after an update? The game goes back to its own texts, those of its version. A translation installed by hand is set aside, not deleted.',
        )}
      </small>
      <div className="row">
        {state === 'sure' ? (
          <>
            <button className="btn btn--sm" onClick={run}>
              {t('Fix')}
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => setState('idle')}>
              {t('Cancel')}
            </button>
          </>
        ) : (
          <button className="btn btn--ghost btn--sm" disabled={state === 'busy'} onClick={() => setState('sure')}>
            {t('Repair translations')}
          </button>
        )}
        {state === 'done' && <span className="green small">{t('Repaired: restart the game.')}</span>}
        {state === 'clean' && <span className="green small">{t('Nothing to repair: the game already uses its own texts.')}</span>}
        {state === 'failed' && (
          <span className="red small">
            {error === 'not-a-game-folder' ? t('This folder is not the game’s.') : t('Could not do it: close the game and try again.')}
          </span>
        )}
      </div>
    </div>
  )
}
