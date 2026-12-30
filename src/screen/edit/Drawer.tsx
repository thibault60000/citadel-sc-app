import { memo, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import { Item } from '@core/components/cockpit/Item'
import type { View } from '@core/components/cockpit/scenes'
import type { WCtx, WidgetDef, WidgetId } from '@core/components/cockpit/widgets/types'
import type { Lang } from '@core/i18n/languages'
import type { Placed } from '@core/lib/board'
import type { T } from '../../ui'
import { CATALOG, CATEGORIES, countInCat, HEAVY_3D_WIDGETS, searchCatalog, type CatId, type CatalogEntry } from './widgetCatalog'

const BOX = { w: 150, h: 78 }
const noop = () => undefined

const FIRST_CATEGORY: Record<View, CatId> = { all: 'flight', ship: 'ship', ground: 'ground', foot: 'person' }
const VIEW_HINT: Record<Exclude<View, 'all'>, string> = {
  ship: 'In a ship view: shown in a ship.',
  ground: 'Vehicle view: shown in a ground vehicle.',
  foot: 'On foot view: shown on foot.',
}

const Preview = memo(function Preview({ c, def, skin }: { c: WCtx; def: WidgetDef; skin: string }) {
  if (HEAVY_3D_WIDGETS.has(def.id)) {
    return (
      <div className={`ed-preview ed-preview--3d bd-grid bd-grid--${skin}`} aria-hidden="true">
        <div className="ed-3d-badge">
          <Glyph name={def.glyph} size={28} />
          <em>3D</em>
        </div>
      </div>
    )
  }
  const k = Math.min(BOX.w / def.start[0], BOX.h / def.start[1], 1)
  const it: Placed = {
    key: `pv-${def.id}`,
    id: def.id,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    ...(def.id === 'value' ? { gauge: { metric: 'speed', as: 'number' } } : {}),
  }
  return (
    <div className={`ed-preview bd-grid bd-grid--${skin}`} aria-hidden="true" inert>
      <div style={{ width: def.start[0] * k, height: def.start[1] * k }}>
        <Item
          it={it}
          c={c}
          edit={false}
          on={false}
          dragged={false}
          style={{ width: def.start[0], height: def.start[1], transform: `scale(${k})`, transformOrigin: '0 0' }}
          handles={[]}
          onDown={noop}
          onKey={noop}
        />
      </div>
    </div>
  )
})

const WidgetTile = memo(function WidgetTile({
  entry,
  t,
  c,
  skin,
  compact,
  showSub,
  onGrab,
  onAdd,
}: {
  entry: CatalogEntry
  t: T
  c: WCtx
  skin: string
  compact: boolean
  showSub: boolean
  onGrab?: (id: WidgetId, e: ReactPointerEvent) => void
  onAdd: (id: WidgetId) => void
}) {
  const { def, cat } = entry
  return (
    <div
      role="button"
      tabIndex={0}
      className={`ed-add ed-add--${cat.tone}${compact ? ' is-compact' : ''}`}
      onPointerDown={onGrab && ((e) => onGrab(def.id, e))}
      onClick={onGrab ? undefined : () => onAdd(def.id)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        onAdd(def.id)
      }}
      title={t(def.name)}
    >
      {compact ? (
        <div className="ed-add-row">
          <Glyph name={def.glyph} size={16} />
          <div className="ed-add-txt">
            <span>{t(def.name)}</span>
            {showSub && <small>{t(entry.subName)}</small>}
          </div>
          {HEAVY_3D_WIDGETS.has(def.id) && <em className="ed-add-tag">3D</em>}
        </div>
      ) : (
        <>
          <Preview c={c} def={def} skin={skin} />
          <div className="ed-add-foot">
            <span>{t(def.name)}</span>
            {showSub && <small>{t(entry.subName)}</small>}
          </div>
        </>
      )}
    </div>
  )
})

export function Drawer({
  t,
  c,
  skin,
  view,
  onGrab,
  onAdd,
}: {
  t: T
  c: WCtx
  skin: string
  view: View
  // Without it (on a phone), widgets are tapped instead of dragged.
  onGrab?: (id: WidgetId, e: ReactPointerEvent) => void
  onAdd: (id: WidgetId) => void
}) {
  const [catId, setCatId] = useState<CatId>(FIRST_CATEGORY[view])
  const [subId, setSubId] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [compact, setCompact] = useState(false)

  const activeCat = CATEGORIES.find((x) => x.id === catId) ?? CATEGORIES[0]
  const q = query.trim().toLowerCase()

  const entries = useMemo(() => {
    if (q) return searchCatalog(q, c.loc.slice(0, 2) as Lang, t)
    return CATALOG.filter((e) => e.cat.id === catId && (subId === 'all' || e.subId === subId))
  }, [q, catId, subId, c.loc, t])

  const grouped = useMemo(() => {
    if (q || subId !== 'all') return null
    const map = new Map<string, { name: string; items: CatalogEntry[] }>()
    for (const e of entries) {
      const bucket = map.get(e.subId) ?? { name: e.subName, items: [] }
      bucket.items.push(e)
      map.set(e.subId, bucket)
    }
    return [...map.entries()]
  }, [entries, q, subId])

  const pickCat = (id: CatId) => {
    setCatId(id)
    setSubId('all')
    if (query) setQuery('')
  }

  return (
    <div className="ed-drawer">
      <div className="ed-drawer-top">
        <div className="ed-search-row">
          <div className="ed-search">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Search a widget (shield, 3D, mining, map…)')}
              aria-label={t('Search a widget')}
            />
            {query && (
              <button type="button" className="ed-search-x" onClick={() => setQuery('')} aria-label={t('Clear')}>
                ×
              </button>
            )}
          </div>
          <button
            type="button"
            className="ed-mode-btn"
            aria-pressed={compact}
            onClick={() => setCompact((v) => !v)}
            title={t(compact ? 'Show previews' : 'Compact list')}
          >
            <Glyph name={compact ? 'g-mode' : 'g-file'} size={15} />
          </button>
        </div>

        <div className="ed-cats" role="tablist" aria-label={t('Widget categories')}>
          {CATEGORIES.map((cat) => {
            const on = !q && cat.id === catId
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={`ed-cat ed-cat--${cat.tone}${on ? ' is-on' : ''}`}
                onClick={() => pickCat(cat.id)}
              >
                <Glyph name={cat.glyph} size={14} />
                <span>{t(cat.name)}</span>
                <em>{countInCat(cat.id)}</em>
              </button>
            )
          })}
        </div>

        {!q && (
          <div className="ed-subs" role="group" aria-label={t('Subcategories')}>
            <button type="button" className={`ed-sub${subId === 'all' ? ' is-on' : ''}`} onClick={() => setSubId('all')}>
              {t('All')}
            </button>
            {activeCat.subs.map((sub) => (
              <button key={sub.id} type="button" className={`ed-sub${subId === sub.id ? ' is-on' : ''}`} onClick={() => setSubId(sub.id)}>
                {t(sub.name)} <em>{sub.ids.length}</em>
              </button>
            ))}
          </div>
        )}

        {view !== 'all' && <p className="ed-hint ed-drawer-hint">{t(VIEW_HINT[view])}</p>}
      </div>

      <div className="ed-sheet-body ed-drawer-body">
        {!entries.length ? (
          <p className="muted small">{t('No widget matches this search.')}</p>
        ) : grouped ? (
          grouped.map(([id, group]) => (
            <section key={id} className="ed-group">
              <h3 className="ed-label ed-sub-head">
                <span>{t(group.name)}</span>
                <em>{group.items.length}</em>
              </h3>
              <div className={`ed-catalog${compact ? ' is-compact' : ''}`}>
                {group.items.map((entry) => (
                  <WidgetTile key={entry.def.id} entry={entry} t={t} c={c} skin={skin} compact={compact} showSub={false} onGrab={onGrab} onAdd={onAdd} />
                ))}
              </div>
            </section>
          ))
        ) : (
          <div className={`ed-catalog${compact ? ' is-compact' : ''}`}>
            {entries.map((entry) => (
              <WidgetTile key={entry.def.id} entry={entry} t={t} c={c} skin={skin} compact={compact} showSub={Boolean(q)} onGrab={onGrab} onAdd={onAdd} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
