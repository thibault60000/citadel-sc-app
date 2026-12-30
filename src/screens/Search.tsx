import { useEffect, useState } from 'react'
import type { DesktopBundle } from '@core/lib/pack'
import { siteSearch, type SearchCat, type SearchHit } from '../api'
import { useSettings } from '../store'
import { Empty, Icon, PageHead, Pic, toneVar, type IconName, type T, type Tone } from '../ui'
import { iconOf, labelOf, toneOf } from './searchKinds'
import { SearchSheet } from './SearchSheet'

const CATEGORIES: { id: SearchCat | null; name: string; icon: IconName; tone: Tone }[] = [
  { id: null, name: 'All', icon: 'i-grid', tone: 'ink' },
  { id: 'ships', name: 'Ships and components', icon: 'i-ship', tone: 'blue' },
  { id: 'gear', name: 'Weapons and gear', icon: 'i-target', tone: 'violet' },
  { id: 'map', name: 'Places', icon: 'i-pin', tone: 'green' },
  { id: 'eco', name: 'Ores and trade', icon: 'i-gem', tone: 'amber' },
  { id: 'craft', name: 'Crafting', icon: 'i-wrench', tone: 'violet' },
  { id: 'jobs', name: 'Contracts', icon: 'i-news', tone: 'green' },
]

export function Search({ t, bundle, autoFocus }: { t: T; bundle: DesktopBundle | null; autoFocus?: boolean }) {
  const [s] = useSettings()
  const [text, setText] = useState('')
  const [category, setCategory] = useState<SearchCat | null>(null)
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [counts, setCounts] = useState<Partial<Record<string, number>>>({})
  const [failed, setFailed] = useState(false)
  const [picked, setPicked] = useState<SearchHit | null>(null)

  useEffect(() => {
    const query = text.trim()
    if (query.length < 2) {
      setHits(null)
      setCounts({})
      setPicked(null)
      return
    }
    let gone = false
    const wait = setTimeout(() => {
      siteSearch(s.site, s.lang, query, category)
        .then((r) => {
          if (gone) return
          setHits(r.hits)
          setCounts(r.counts)
          setFailed(false)
          setPicked(r.hits[0] ?? null)
        })
        .catch(() => !gone && setFailed(true))
    }, 200)
    return () => {
      gone = true
      clearTimeout(wait)
    }
  }, [text, category, s.site, s.lang])

  const total = Object.values(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0)

  return (
    <div className="screen">
      <PageHead
        icon="i-search"
        eyebrow={t('Citadel database')}
        title={t('Search')}
        lead={t('The info on a ship, a weapon, a component, a place or an ore, at a glance.')}
      />
      <label className="searchbox">
        <Icon name="i-search" size={20} />
        <input
          type="search"
          value={text}
          autoFocus={autoFocus}
          placeholder={t('A ship, a weapon, a component, a place, an ore…')}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="tabs tabs--chips">
        {CATEGORIES.map(({ id, name, icon, tone }) => {
          const count = id ? counts[id] : total
          return (
            <button key={id ?? 'all'} className="tab" aria-current={category === id} style={{ '--tone': toneVar(tone) }} onClick={() => setCategory(id)}>
              <Icon name={icon} size={15} />
              {t(name)}
              {hits && count ? <span className="count">{count}</span> : null}
            </button>
          )
        })}
      </div>
      {failed && <p className="note note--red">{t('The site does not answer.')}</p>}
      {hits && !hits.length && <Empty icon="i-search" title={t('No result.')} text={t('Try another word, or another category.')} />}
      {!hits && <Empty icon="i-search" title={t('Type at least two letters')} text={t('For example: Gladius, P4-AR, Quantainium, Area 18, FR-76…')} />}
      {hits && hits.length > 0 && (
        <div className="results">
          <ul className="hits">
            {hits.map((hit) => (
              <li key={hit.href}>
                <button
                  className={`hit${picked?.href === hit.href ? ' on' : ''}`}
                  style={{ '--tone': toneVar(toneOf(hit.kind)) }}
                  onClick={() => setPicked(hit)}
                >
                  <Pic src={hit.image} px={160} icon={iconOf(hit.kind)} tone={toneOf(hit.kind)} />
                  <span className="hit-text">
                    <strong>{hit.title}</strong>
                    <span className="muted small">{hit.sub}</span>
                  </span>
                  <span className="hit-kind">{t(labelOf(hit.kind))}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="results-sheet">{picked && <SearchSheet t={t} hit={picked} bundle={bundle} />}</div>
        </div>
      )}
    </div>
  )
}
