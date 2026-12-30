import type { ReactNode } from 'react'
import { LANG_INFO, type Lang } from '@core/i18n/languages'
import { rewardText, type DesktopMission } from '@core/lib/pack'
import { siteUrl } from '../api'
import { useSettings } from '../store'
import { Icon, openSite, Tag, type IconName, type T } from '../ui'

const decimalOf = (lang: Lang) => (1.5).toLocaleString(LANG_INFO[lang].intl).charAt(1)

const range = (t: T, a: number, b: number) => (a === b ? String(a) : t('{min} to {max}', { min: a, max: b }))

const MODE_ICON: Record<string, IconName> = { fps: 'i-target', ship: 'i-ship', both: 'i-target', mining: 'i-pick', salvage: 'i-recycle', cargo: 'i-box' }

function Notches({ value, max = 6 }: { value: [number, number]; max?: number }) {
  return (
    <span className="notches" aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < value[0] ? 'on' : i < value[1] ? 'maybe' : undefined} />
      ))}
    </span>
  )
}

function SiteLink({ href, children }: { href: string; children: ReactNode }) {
  const [s] = useSettings()
  return (
    <a
      className="link"
      href={siteUrl(s.site, s.lang, href)}
      onClick={(e) => {
        e.preventDefault()
        openSite(s.site, s.lang, href)
      }}
    >
      {children}
    </a>
  )
}

const MAX_BLUEPRINTS = 8

function reputation({ rep, repMax }: DesktopMission): string | null {
  if (!rep) return null
  return repMax && repMax !== rep ? `${rep}–${repMax}` : String(rep)
}

export function MissionCard({ mission, t }: { mission: DesktopMission; t: T }) {
  const [s] = useSettings()
  const reward = mission.reward[1] ? rewardText(mission.reward[0], mission.reward[1], decimalOf(s.lang)) : null
  const rep = reputation(mission)
  return (
    <article className="card mission">
      <header className="mission-head">
        <span className="mission-icon">
          <Icon name={MODE_ICON[mission.kind] ?? 'i-news'} size={18} />
        </span>
        <div className="mission-title">
          <p className="eyebrow">
            {mission.type}
            {mission.systems.length > 0 && <span> · {mission.systems.join(', ')}</span>}
          </p>
          <h3>{mission.title}</h3>
        </div>
      </header>
      <div className="chips">
        {mission.illegal && <Tag state="danger">{t('Illegal')}</Tag>}
        {mission.tags.mode && <span className="chip">{mission.tags.mode}</span>}
        {mission.tags.place && <span className="chip">{mission.tags.place}</span>}
        {mission.tags.bp && <span className="chip chip--violet">BP</span>}
        {mission.shareable && <span className="chip">{t('Shareable')}</span>}
      </div>
      <dl className="facts">
        {reward && (
          <div className="fact fact--wide">
            <dt>{t('Reward')}</dt>
            <dd className="fact-big amber">
              {reward} <small>aUEC</small>
            </dd>
          </div>
        )}
        {rep && (
          <div className="fact">
            <dt>{t('Reputation')}</dt>
            <dd className="fact-big">+{rep}</dd>
          </div>
        )}
        {mission.difficulty && (
          <div className="fact">
            <dt>{t('Difficulty')}</dt>
            <dd>
              <span className="fact-big">{range(t, mission.difficulty[0], mission.difficulty[1])}</span>
              <small> / 6</small>
              <Notches value={mission.difficulty} />
            </dd>
          </div>
        )}
        {mission.enemies && (
          <div className="fact">
            <dt>{t('Enemies')}</dt>
            <dd>
              <span className="fact-big">{range(t, mission.enemies.min, mission.enemies.max)}</span>
              {mission.enemies.faction && <small> {mission.enemies.faction}</small>}
            </dd>
          </div>
        )}
      </dl>
      {mission.blueprints.length > 0 && (
        <div className="mission-bp">
          <span className="label">
            <Icon name="i-wrench" size={13} /> {t('Possible blueprints')} <b>{mission.blueprints.length}</b>
          </span>
          <div className="chips">
            {mission.blueprints.slice(0, MAX_BLUEPRINTS).map((b) => (
              <span key={b} className="chip">
                {b}
              </span>
            ))}
            {mission.blueprints.length > MAX_BLUEPRINTS && <span className="chip chip--more">+{mission.blueprints.length - MAX_BLUEPRINTS}</span>}
          </div>
        </div>
      )}
      <footer className="mission-foot">
        <span />
        <SiteLink href={`/contracts/${mission.id}`}>
          {t('See on the site')} <Icon name="i-external" size={12} />
        </SiteLink>
      </footer>
    </article>
  )
}
