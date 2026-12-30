import { useState } from 'react'
import { latestApp } from '../../api'
import { useSettings } from '../../store'
import type { T } from '../../ui'
import { LINUX, newer } from '../Update'

type State = { is: 'idle' | 'busy' | 'fresh' | 'failed' } | { is: 'newer'; version: string }

export function UpdateCheck({ t, mine }: { t: T; mine: string }) {
  const [s] = useSettings()
  const [state, setState] = useState<State>({ is: 'idle' })
  const check = () => {
    setState({ is: 'busy' })
    latestApp(s.site, LINUX)
      .then((version) => setState(version && newer(version, mine) ? { is: 'newer', version } : { is: 'fresh' }))
      .catch(() => setState({ is: 'failed' }))
  }
  return (
    <div className="row">
      <button className="btn btn--ghost btn--sm" disabled={state.is === 'busy' || !mine} onClick={check}>
        {t('Check for updates')}
      </button>
      {state.is === 'fresh' && <span className="green small">{t('Up to date')}</span>}
      {state.is === 'failed' && <span className="red small">{t('Site unreachable')}</span>}
      {state.is === 'newer' && <span className="small">{t('Citadel {v} is available', { v: state.version })}</span>}
    </div>
  )
}
