import { useEffect, useState, type ReactNode } from 'react'
import { openUrl } from '@tauri-apps/plugin-opener'
import type { T } from '@core/components/cockpit/format'
import { Icon, type IconName } from '@core/components/icon'
import type { Lang } from '@core/i18n/languages'
import { sitePicture, siteUrl } from './api'
import { useSettings } from './store'

export { Icon, type IconName, type T }

export const openSite = (site: string, lang: Lang, href: string) => void openUrl(siteUrl(site, lang, href))

export type Tone = 'green' | 'blue' | 'violet' | 'amber' | 'ink'
export const toneVar = (tone: Tone) => (tone === 'ink' ? 'var(--ink-3)' : `var(--${tone})`)

export function Pic({
  src,
  px = 320,
  icon = 'i-hex',
  alt = '',
  tone = 'ink',
}: {
  src: string | null | undefined
  px?: number
  icon?: IconName
  alt?: string
  tone?: Tone
}) {
  const [s] = useSettings()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    if (!src) return
    let gone = false
    void sitePicture(s.site, src, px).then((u) => !gone && setUrl(u))
    return () => {
      gone = true
    }
  }, [src, px, s.site])
  const render = !!src?.startsWith('/img/r')
  return (
    <span className={`pic${render ? ' pic--render' : ''}${url ? ' pic--on' : ''}`} style={{ '--tone': toneVar(tone) }}>
      {url ? <img src={url} alt={alt} draggable={false} /> : <Icon name={icon} size={28} />}
    </span>
  )
}

export function Switch({
  on,
  onChange,
  label,
  hint,
  disabled,
}: {
  on: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  hint?: ReactNode
  disabled?: boolean
}) {
  return (
    <label className={`switch${disabled ? ' switch--off' : ''}`}>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-knob" />
      </span>
      <span className="switch-text">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
    </label>
  )
}

export function PageHead({
  eyebrow,
  title,
  lead,
  tone = 'ink',
  icon,
  children,
}: {
  eyebrow: string
  title: string
  lead?: string
  tone?: Tone
  icon?: IconName
  children?: ReactNode
}) {
  return (
    <header className="page-head" style={{ '--tone': toneVar(tone) }}>
      {icon && (
        <span className="page-head-mark">
          <Icon name={icon} size={20} />
        </span>
      )}
      <div className="page-head-main">
        <h1>
          {title}
          <span className="page-head-eyebrow">{eyebrow}</span>
        </h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      {children && <div className="page-head-side">{children}</div>}
    </header>
  )
}

export type State = 'live' | 'ok' | 'danger' | 'unsure' | 'plain'
export const Tag = ({ state = 'plain', children }: { state?: State; children: ReactNode }) => <span className={`tag tag--${state}`}>{children}</span>

export function Empty({ icon, title, text, tone = 'ink', children }: { icon: IconName; title: string; text?: string; tone?: Tone; children?: ReactNode }) {
  return (
    <div className="empty" style={{ '--tone': toneVar(tone) }}>
      <span className="empty-mark">
        <Icon name={icon} size={26} />
      </span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {children}
    </div>
  )
}
