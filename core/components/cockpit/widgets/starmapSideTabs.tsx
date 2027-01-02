import { encodeMarkerCode, findBody, isDayAt, KIND_LABELS, POIS, resolveLocation, SERVICE_LABELS, type ServiceId } from '../../../lib/mapdata'
import { Glyph } from '../glyphs'
import type { DangerKind, StarMapSideProps } from './starmapSide'

const DANGERS: [DangerKind, string][] = [
  ['interdiction', 'Interdiction'],
  ['pirates', 'Pirates'],
  ['pvp', 'Active PvP'],
  ['camp', 'Camp'],
]

export function PlacesTab(p: StarMapSideProps) {
  const { t } = p
  return (
    <div className="mp-pane">
      <input className="mp-search" value={p.query} onChange={(e) => p.onQueryChange(e.target.value)} placeholder={t('Search location…')} />

      {p.focusBody && !p.query && (
        <div className="mp-body-acts">
          {p.effectiveStartId !== p.focusBody.id && (
            <button type="button" className="is-go" onClick={() => p.onPlotRoute([p.focusBody!.id])}>
              {t('ROUTE HERE')}
            </button>
          )}
          <button
            type="button"
            className={p.customStartId === p.focusBody.id ? 'is-on' : undefined}
            onClick={() => p.onToggleStartHere(p.focusBody!.id, p.focusBody!.name)}
          >
            {p.customStartId === p.focusBody.id ? t('ACTIVE START') : t('START HERE')}
          </button>
        </div>
      )}

      {p.focusBody && p.moonsOfFocus.length > 0 && !p.query && (
        <div className="mp-moons">
          {p.moonsOfFocus.map((m) => (
            <button key={m.id} type="button" onClick={() => p.onOpenBody(m.id)}>
              <b>{m.name}</b>
              <small>{t('Moon')}</small>
            </button>
          ))}
        </div>
      )}

      <ul className="mp-list">
        {p.visiblePois.map((poi) => {
          const b = findBody(poi.body)
          const day = b && poi.lat !== undefined && poi.lon !== undefined && !poi.orbitAlt ? isDayAt(b, poi.lat, poi.lon, p.nowMs) : null
          const isDest = p.routeDests.includes(poi.id)
          const isStart = p.customStartId === poi.id
          return (
            <li key={poi.id} className={isDest ? 'is-on' : undefined}>
              <div className="mp-poi-row">
                <button type="button" className="mp-poi-main" onClick={() => p.onInspectPoi(poi)}>
                  <div className="mp-li-head">
                    <b>{poi.name}</b>
                    {day !== null && <em className={day ? 'is-day' : 'is-night'}>{day ? t('DAY') : t('NIGHT')}</em>}
                  </div>
                  <small>
                    {t(KIND_LABELS[poi.kind])}
                    {poi.services.length > 0
                      ? ` · ${poi.services
                          .slice(0, 3)
                          .map((s) => t(SERVICE_LABELS[s]))
                          .join(', ')}`
                      : ''}
                  </small>
                </button>
                <div className="mp-poi-btns">
                  <button type="button" className="mp-go-btn" title={t('Plot route to this location')} onClick={() => p.onPlotRoute([poi.id])}>
                    {t('ROUTE')}
                  </button>
                  {p.routeDests.length > 0 && !isDest && (
                    <button type="button" className="mp-sm-btn" title={t('Add as waypoint')} onClick={() => p.onAddStop(poi.id)}>
                      +
                    </button>
                  )}
                  <button
                    type="button"
                    className={`mp-sm-btn${isStart ? ' is-on' : ''}`}
                    title={t('Set as starting point')}
                    onClick={() => p.onToggleStartHere(poi.id, poi.name)}
                  >
                    A
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function ServicesTab(p: StarMapSideProps) {
  const { t } = p
  return (
    <div className="mp-pane">
      <div className="mp-svcs">
        {(Object.keys(SERVICE_LABELS) as ServiceId[]).map((s) => (
          <button key={s} type="button" className={p.svcFilter === s ? 'is-on' : undefined} onClick={() => p.onSvcFilterChange(p.svcFilter === s ? null : s)}>
            {t(SERVICE_LABELS[s])}
          </button>
        ))}
      </div>
      <ul className="mp-list">
        {POIS.filter((poi) => poi.sys === p.sys && (!p.svcFilter || poi.services.includes(p.svcFilter)))
          .slice(0, 40)
          .map((poi) => (
            <li key={poi.id}>
              <div className="mp-poi-row">
                <button type="button" className="mp-poi-main" onClick={() => p.onInspectPoi(poi)}>
                  <div className="mp-li-head">
                    <b>{poi.name}</b>
                    <em>{poi.body ? poi.body.toUpperCase() : p.sys.toUpperCase()}</em>
                  </div>
                  <small>{poi.services.map((s) => t(SERVICE_LABELS[s])).join(' · ')}</small>
                </button>
                <div className="mp-poi-btns">
                  <button type="button" className="mp-go-btn" onClick={() => p.onPlotRoute([poi.id])}>
                    {t('ROUTE')}
                  </button>
                </div>
              </div>
            </li>
          ))}
      </ul>
    </div>
  )
}

export function PartyTab(p: StarMapSideProps) {
  const { t } = p
  return (
    <div className="mp-pane">
      <ul className="mp-list">
        {p.partyPins.map((m) => (
          <li key={m.id}>
            <div className="mp-poi-row">
              <button type="button" className="mp-poi-main" onClick={() => p.onFocusBodyLatLon(m.bodyId, m.lat, m.lon)}>
                <div className="mp-li-head">
                  <b>{m.label}</b>
                  <em className="is-day">{t('ONLINE')}</em>
                </div>
                <small>{[m.ship, m.location].filter(Boolean).join(' · ')}</small>
              </button>
              {m.nodeId && (
                <div className="mp-poi-btns">
                  <button type="button" className="mp-go-btn" onClick={() => p.onPlotRoute([m.nodeId!], `${t('Join')} ${m.label}`)}>
                    {t('ROUTE')}
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
        {p.beacons.map((b) => {
          const loc = resolveLocation([b.location])
          const targetNode = loc.poi?.id ?? loc.body?.id ?? null
          return (
            <li key={b.id} className="is-warn">
              <div className="mp-poi-row">
                <button type="button" className="mp-poi-main" onClick={() => loc.body && p.onOpenBody(loc.body.id)}>
                  <div className="mp-li-head">
                    <b>
                      [{b.kind.toUpperCase()}] {b.fromHandle}
                    </b>
                  </div>
                  <small>{b.location}</small>
                </button>
                {targetNode && (
                  <div className="mp-poi-btns">
                    <button type="button" className="mp-go-btn" onClick={() => p.onPlotRoute([targetNode], `[${b.kind.toUpperCase()}] ${b.fromHandle}`)}>
                      {t('ROUTE')}
                    </button>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function MissionsTab(p: StarMapSideProps) {
  const { t } = p
  return (
    <div className="mp-pane">
      {!p.missionPins.length && <p className="wd-note">{t('No active contract detected.')}</p>}
      <ul className="mp-list">
        {p.missionPins.map((m) => (
          <li key={m.id} className={p.routeLabel === m.title ? 'is-on' : undefined}>
            <div className="mp-poi-row">
              <button type="button" className="mp-poi-main" disabled={!m.nodeId} onClick={() => p.onFocusBodyLatLon(m.bodyId, m.lat, m.lon)}>
                <div className="mp-li-head">
                  <b>{m.title}</b>
                </div>
                <small>{m.nodeId ? `${m.label} · ${m.sys.toUpperCase()}` : t('The game gives no place for it')}</small>
              </button>
              {m.nodeId && (
                <div className="mp-poi-btns">
                  <button type="button" className="mp-go-btn" onClick={() => m.nodeId && p.onPlotRoute([m.nodeId], m.title)}>
                    {p.routeLabel === m.title ? t('PLOTTED') : t('ROUTE')}
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MarkersTab(p: StarMapSideProps) {
  const { t } = p
  return (
    <div className="mp-pane">
      <div className="mp-mk-form">
        <input value={p.mkName} onChange={(e) => p.onMkNameChange(e.target.value)} placeholder={t('Marker name…')} />
        <button type="button" onClick={p.onAddMarker}>
          + {t('Set marker')}
        </button>
      </div>
      <div className="mp-mk-form">
        <input value={p.mkCode} onChange={(e) => p.onMkCodeChange(e.target.value)} placeholder="CIT-MK-..." />
        <button type="button" onClick={p.onImportMarker}>
          {t('Import')}
        </button>
      </div>
      <ul className="mp-list">
        {!p.markers.length && <li className="wd-note">{t('No saved markers.')}</li>}
        {p.markers.map((m) => (
          <li key={m.id}>
            <div className="mp-mk-row">
              <button type="button" onClick={() => p.onFocusBodyLatLon(m.body, m.lat, m.lon)}>
                <b>{m.name}</b>
                <small>
                  {(m.body ?? m.sys).toUpperCase()} · {m.lat.toFixed(1)}°, {m.lon.toFixed(1)}°
                </small>
              </button>
              {m.body && (
                <button type="button" className="mp-go-btn" onClick={() => p.onPlotRoute([m.body!], m.name)}>
                  {t('ROUTE')}
                </button>
              )}
              <button type="button" className="mp-mk-act" title={t('Copy share code')} onClick={() => p.onCopyMarkerCode(encodeMarkerCode(m))}>
                <Glyph name="g-copy" size={12} />
              </button>
              <button type="button" className="mp-mk-act" aria-label={t('Delete')} onClick={() => p.onDeleteMarker(m.id)}>
                ×
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DangersTab(p: StarMapSideProps) {
  const { t } = p
  return (
    <div className="mp-pane">
      <div className="mp-svcs">
        {DANGERS.map(([k, lbl]) => (
          <button key={k} type="button" className="is-danger" onClick={() => p.onReportDanger(k)}>
            + {t(lbl)}
          </button>
        ))}
      </div>
      <ul className="mp-list">
        {p.dangerPins.map((d) => (
          <li key={d.id} className="is-danger">
            <button type="button" onClick={() => p.onFocusBodyLatLon(d.bodyId, d.lat, d.lon)}>
              <div className="mp-li-head">
                <b>{d.label}</b>
              </div>
              <small>
                {t('Reported by')} {d.by}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
