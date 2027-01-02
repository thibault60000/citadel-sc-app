import type { RefObject } from 'react'
import {
  formatDistMkm,
  formatEtaSec,
  KIND_LABELS,
  findPoi,
  SERVICE_LABELS,
  SYSTEMS,
  type CelestialBody,
  type MapPoi,
  type QuantumDrive,
  type RouteLeg,
  type RouteNode,
  type RouteOption,
  type SysId,
} from '../../../lib/mapdata'
import { Glyph } from '../glyphs'
import type { MapMarkerPin } from './starmap3d'
import type { DangerPinItem } from './starmapRouteTab'
import type { Room } from './types'

export interface MapFilters {
  stations: boolean
  outposts: boolean
  bunkers: boolean
  oms: boolean
  grid: boolean
  party: boolean
  missions: boolean
  dangers: boolean
}

interface StarMapStageProps {
  t: (k: string) => string
  room: Room
  sys: SysId
  sideOpen: boolean
  focusBody: CelestialBody | null
  herePoiName: string | null
  focusStation: MapPoi | null
  stationParentBody: CelestialBody | null
  parentPlanet: CelestialBody | null
  customStartId: string | null
  effectiveStartNode: RouteNode | null
  finalDestId: string | null
  finalDestNode: RouteNode | null
  activeOpt: RouteOption | null
  routeOptions: RouteOption[]
  routeOptIdx: number
  activeRouteEta: number
  nextLeg: RouteLeg | null
  drive: QuantumDrive
  routeDangers: DangerPinItem[]
  safeAltIdx: number
  riskKey: string
  riskDismissed: string | null
  filtersOpen: boolean
  filters: MapFilters
  pins: MapMarkerPin[]
  toast: string | null
  canvasRef: RefObject<HTMLCanvasElement | null>
  pinsRef: RefObject<HTMLDivElement | null>
  onResetToSystem: (sysId?: SysId) => void
  onOpenBody: (bodyId: string) => void
  onOpenStation3D: (poi: MapPoi) => void
  onToggleSide: () => void
  onOpenRouteTab: () => void
  onPlotRoute: (destIds: string[]) => void
  onToggleStartHere: (nodeId: string, label: string) => void
  onZoomOut: () => void
  onPickOption: (idx: number, quiet: boolean) => void
  onDismissRisk: (key: string) => void
  onClearRoute: () => void
  onToggleFiltersOpen: () => void
  onToggleFilter: (k: keyof MapFilters) => void
  onReportDanger: () => void
  onGrabShowLocation: () => void
  onFindMe: () => void
  onPressKey?: (action: string) => void
}

const FILTER_LABELS: [keyof MapFilters, string][] = [
  ['stations', 'Stations & Comm Arrays'],
  ['outposts', 'Outposts & cities'],
  ['bunkers', 'Bunkers'],
  ['oms', 'OM1–OM6 points'],
  ['grid', 'Lat / lon grid'],
  ['party', 'Party & friends'],
  ['missions', 'Active missions'],
  ['dangers', 'Reported hazards'],
]

function nextStep(p: StarMapStageProps, leg: RouteLeg): string {
  if (leg.cut) return `${p.t('To')} ${leg.bName} · ${p.t('CUT AT')} ${formatDistMkm(leg.cut.leftMkm)}`
  if (leg.jump) return `${p.t('Jump gate')} → ${leg.bName}`
  return `${p.effectiveStartNode?.name ?? ''} → ${p.finalDestNode?.name ?? leg.bName}`
}

export function StarMapStage(p: StarMapStageProps) {
  const { t, room } = p
  return (
    <div className="mp-stage">
      <div className="mp-top">
        <div className="mp-crumb">
          <button type="button" onClick={() => p.onResetToSystem()}>
            {p.sys.toUpperCase()}
          </button>
          {p.parentPlanet && (
            <>
              <i>›</i>
              <button type="button" onClick={() => p.onOpenBody(p.parentPlanet!.id)}>
                {p.parentPlanet.name.toUpperCase()}
              </button>
            </>
          )}
          {p.focusStation && p.stationParentBody && (
            <>
              <i>›</i>
              <button type="button" onClick={() => p.onOpenBody(p.stationParentBody!.id)}>
                {p.stationParentBody.name.toUpperCase()}
              </button>
            </>
          )}
          {(p.focusStation || p.focusBody) && (
            <>
              <i>›</i>
              <strong>{(p.focusStation?.name ?? p.focusBody?.name ?? '').toUpperCase()}</strong>
            </>
          )}
        </div>

        <div className="mp-sys-sw">
          {SYSTEMS.map((s) => (
            <button key={s.id} type="button" className={p.sys === s.id ? 'is-on' : undefined} onClick={() => p.onResetToSystem(s.id)}>
              {s.name.toUpperCase()}
            </button>
          ))}
          {room.w >= 280 && (
            <button
              type="button"
              className={`mp-side-btn${p.sideOpen ? ' is-on' : ''}`}
              onClick={p.onToggleSide}
              title={t(p.sideOpen ? 'Hide side panel' : 'Show side panel')}
              aria-pressed={p.sideOpen}
            >
              <Glyph name="g-file" size={11} />
              <span>{t('PANEL')}</span>
            </button>
          )}
        </div>
      </div>

      {p.focusStation && room.h >= 220 ? (
        <div className="mp-hero mp-hero--station">
          <span className="mp-hero-tag">
            {t('3D STATION')} · {t(KIND_LABELS[p.focusStation.kind]).toUpperCase()}
          </span>
          <b>{p.focusStation.name}</b>
          <small>{p.focusStation.desc ? t(p.focusStation.desc) : (p.focusStation.body ?? p.focusStation.sys).toUpperCase()}</small>
          {p.focusStation.services.length > 0 && (
            <div className="mp-hero-svcs">
              {p.focusStation.services.map((s) => (
                <em key={s}>{t(SERVICE_LABELS[s])}</em>
              ))}
            </div>
          )}
          <div className="mp-hero-acts">
            <button type="button" className="is-go" onClick={() => p.onPlotRoute([p.focusStation!.id])}>
              {t('ROUTE HERE')}
            </button>
            <button
              type="button"
              className={p.customStartId === p.focusStation.id ? 'is-on' : undefined}
              onClick={() => p.onToggleStartHere(p.focusStation!.id, p.focusStation!.name)}
            >
              {p.customStartId === p.focusStation.id ? t('ACTIVE START') : t('START HERE')}
            </button>
            <button type="button" onClick={p.onZoomOut}>
              {p.stationParentBody ? `${t('BACK')} ${p.stationParentBody.name.toUpperCase()}` : t('SYSTEM VIEW')}
            </button>
          </div>
        </div>
      ) : (
        p.focusBody &&
        room.h >= 240 && (
          <div className="mp-hero">
            <b>{p.herePoiName ?? p.focusBody.name}</b>
            <small>
              {p.herePoiName ? `${p.focusBody.name} · ` : ''}
              {p.focusBody.owner ? `${t(p.focusBody.owner)} · ` : ''}
              {p.focusBody.radiusKm} km
            </small>
          </div>
        )
      )}

      {p.routeDangers.length > 0 && p.riskDismissed !== p.riskKey && (
        <div className="mp-risk" role="alert">
          <div className="mp-risk-txt">
            <small>{t('HAZARD REPORTED ON ROUTE')}</small>
            <b>{p.routeDangers[0].label}</b>
          </div>
          <div className="mp-risk-acts">
            {p.safeAltIdx >= 0 && (
              <button type="button" className="is-safe" onClick={() => p.onPickOption(p.safeAltIdx, p.routeOptions[p.safeAltIdx]?.key === 'quiet')}>
                {t('AVOID PIRATES')}
              </button>
            )}
            <button type="button" onClick={() => p.onDismissRisk(p.riskKey)} aria-label={t('Dismiss')}>
              ×
            </button>
          </div>
        </div>
      )}

      <canvas ref={p.canvasRef} className="mp-canvas" aria-label={t('3D Starmap')} />

      <div ref={p.pinsRef} className="mp-pins" aria-hidden="false">
        {p.pins.map((pin) => (
          <button
            key={pin.id}
            data-pin-id={pin.id}
            type="button"
            className={`mp-pin mp-pin--${pin.kind}${pin.dim ? ' is-dim' : ''}${pin.poiId && pin.poiId === p.finalDestId ? ' is-target' : ''}`}
            style={{ transform: `translate3d(${pin.x.toFixed(1)}px,${pin.y.toFixed(1)}px,0) translate(-50%,-50%)` }}
            onClick={() => {
              if (pin.targetBodyId) p.onOpenBody(pin.targetBodyId)
              else if (pin.stationPoiId) {
                const found = findPoi(pin.stationPoiId)
                if (found) p.onOpenStation3D(found)
              } else if (pin.poiId) {
                p.onPlotRoute([pin.poiId])
              }
            }}
          >
            <i className="mp-dot" />
            <span>{pin.kind === 'you' ? pin.label.replace('YOU', t('YOU')) : pin.label}</span>
            {pin.sub && <em>{t(pin.sub)}</em>}
          </button>
        ))}
      </div>

      {p.activeOpt && p.nextLeg && (
        <div className={`mp-route-bar${p.activeOpt.key === 'quiet' ? ' is-quiet' : ''}`}>
          <Glyph name="g-quantum" size={13} />
          {p.routeOptions.length > 1 && (
            <button
              type="button"
              className="mp-rb-mode"
              title={t('Toggle Fastest / Avoid pirates')}
              onClick={() => {
                const next = p.routeOptIdx === 0 ? 1 : 0
                p.onPickOption(next, p.routeOptions[next]?.key === 'quiet')
              }}
            >
              {p.activeOpt.key === 'quiet' ? t('ANTI-PIRATE') : t('DIRECT')}
            </button>
          )}
          <b onClick={p.onOpenRouteTab} style={{ cursor: 'pointer' }}>
            {nextStep(p, p.nextLeg)}
          </b>
          <span>{formatDistMkm(p.activeOpt.totalMkm)}</span>
          <em>~{formatEtaSec(p.activeRouteEta)}</em>
          <small className="mp-rb-drv">{p.drive.name}</small>
          <button type="button" className="mp-rb-x" onClick={p.onClearRoute} aria-label={t('Clear route')}>
            ×
          </button>
        </div>
      )}

      {p.filtersOpen && (
        <div className="mp-fpop">
          {FILTER_LABELS.map(([k, lbl]) => (
            <label key={k}>
              <input type="checkbox" checked={p.filters[k]} onChange={() => p.onToggleFilter(k)} />
              <span>{t(lbl)}</span>
            </label>
          ))}
        </div>
      )}

      <div className="mp-tools">
        <div className="mp-tools-l">
          <button type="button" className={p.filtersOpen ? 'is-on' : undefined} onClick={p.onToggleFiltersOpen}>
            {t('FILTERS')}
          </button>
          {room.w >= 380 && (
            <button type="button" className="is-danger" onClick={p.onReportDanger}>
              {t('HAZARD')}
            </button>
          )}
          <button type="button" onClick={p.onGrabShowLocation} title={t('Get your exact in-game position')}>
            <Glyph name="g-pin" size={12} /> {room.w >= 480 ? t('POSITION') : ''}
          </button>
        </div>
        <div className="mp-tools-r">
          <button type="button" onClick={p.onFindMe}>
            {t('FIND ME')}
          </button>
          {(p.focusBody || p.focusStation) && (
            <button type="button" onClick={p.onZoomOut}>
              {t('ZOOM OUT')}
            </button>
          )}
          {room.w >= 920 && (
            <>
              <button type="button" onClick={() => p.onPressKey?.('pc_starmap')}>
                {t('IN-GAME MAP')}
              </button>
              <button type="button" onClick={() => p.onPressKey?.('pc_mobiglas')}>
                MOBIGLAS
              </button>
            </>
          )}
        </div>
      </div>

      {p.toast && <div className="mp-toast">{p.toast}</div>}
    </div>
  )
}
