import { useEffect, useState } from 'react'
import { getVersion } from '@tauri-apps/api/app'
import { latestApp } from '../api'
import { useSettings } from '../store'
import { Icon, openSite, type T } from '../ui'

export const LINUX = navigator.userAgent.includes('Linux')

// 0.10.0 is newer than 0.9.2.
export const newer = (a: string, b: string) => {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

export function UpdateBanner({ t }: { t: T }) {
  const [s] = useSettings()
  const [next, setNext] = useState<string | null>(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    if (import.meta.env.DEV) return
    void Promise.all([getVersion(), latestApp(s.site, LINUX).catch(() => null)]).then(([mine, latest]) =>
      setNext(latest && newer(latest, mine) ? latest : null),
    )
  }, [s.site])

  if (!next || hidden) return null
  return (
    <div className="banner">
      <Icon name="i-download" size={20} />
      <div className="grow">
        <strong>{t('Citadel {v} is available', { v: next })}</strong>
        <span className="muted small">{t('Download it and run the installer: your settings and your screens are kept.')}</span>
      </div>
      <button className="btn btn--sm" onClick={() => openSite(s.site, s.lang, LINUX ? '/companion/download?os=linux' : '/companion/download')}>
        {t('Download')}
      </button>
      <button className="icon-btn" aria-label={t('Later')} title={t('Later')} onClick={() => setHidden(true)}>
        ×
      </button>
    </div>
  )
}
