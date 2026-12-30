import { useEffect, useState } from 'react'
import type { DesktopBundle } from '@core/lib/pack'
import { quickSheet, type QuickSheet, type SearchHit } from '../api'
import { useSettings } from '../store'
import { Icon, openSite, Pic, toneVar, type T } from '../ui'
import { MissionCard } from './MissionCard'
import { iconOf, labelOf, toneOf } from './searchKinds'

export function SearchSheet({ t, hit, bundle }: { t: T; hit: SearchHit; bundle: DesktopBundle | null }) {
  const [s] = useSettings()
  // undefined while loading, null when the site has no sheet for this result
  const [sheet, setSheet] = useState<QuickSheet | null | undefined>(undefined)
  const contract = /^\/contracts\/([^/?#]+)$/.exec(hit.href)?.[1]
  const mission = contract ? bundle?.missions.find((m) => m.id === contract) : undefined

  useEffect(() => {
    setSheet(undefined)
    if (mission) return
    let gone = false
    void quickSheet(s.site, s.lang, hit.href).then((x) => !gone && setSheet(x))
    return () => {
      gone = true
    }
  }, [hit.href, mission, s.site, s.lang])

  if (mission) return <MissionCard mission={mission} t={t} />

  return (
    <article className="card sheet" style={{ '--tone': toneVar(toneOf(hit.kind)) }}>
      <div className="sheet-media">
        <Pic src={sheet?.image ?? hit.image} px={960} icon={iconOf(hit.kind)} tone={toneOf(hit.kind)} />
      </div>
      <div className="sheet-body">
        <p className="eyebrow sheet-kind">{t(labelOf(hit.kind))}</p>
        <h2>{sheet?.title ?? hit.title}</h2>
        <p className="muted">{sheet?.sub ?? hit.sub}</p>
        {sheet === undefined && (
          <p className="muted small">
            <span className="spinner" /> {t('Loading…')}
          </p>
        )}
        {sheet && sheet.facts.length > 0 && (
          <dl className="facts facts--sheet">
            {sheet.facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {sheet?.where && (
          <div className="where">
            <p className="label">{sheet.where.label}</p>
            <ul>
              {sheet.where.items.map((w, i) => (
                <li key={i}>
                  <Icon name="i-pin" size={13} /> {w}
                </li>
              ))}
            </ul>
          </div>
        )}
        {sheet?.text && <p className="sheet-text">{sheet.text}</p>}
        {sheet === null && <p className="muted small">{t('No quick sheet for this result: its page on the site has it all.')}</p>}
        <div className="row">
          <button className="btn btn--sm" onClick={() => openSite(s.site, s.lang, hit.href)}>
            {t('See on the site')} <Icon name="i-external" size={14} />
          </button>
        </div>
      </div>
    </article>
  )
}
