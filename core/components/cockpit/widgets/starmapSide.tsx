import type { ComponentType } from 'react'
import type { CelestialBody, CustomMarker, MapPoi, QuantumDrive, RouteNode, RouteOption, ServiceId, SysId } from '../../../lib/mapdata'
import type { SocialDanger } from '../../../lib/social'
import { StarMapRouteTab, type DangerPinItem, type RouteSearchHit } from './starmapRouteTab'
import { DangersTab, MarkersTab, MissionsTab, PartyTab, PlacesTab, ServicesTab } from './starmapSideTabs'

export type DangerKind = SocialDanger['kind']

export type SideTab = 'route' | 'places' | 'services' | 'party' | 'missions' | 'markers' | 'dangers'

export interface PartyPinItem {
  id: string
  label: string
  nodeId: string | null
  bodyId: string | null
  lat: number
  lon: number
  ship?: string | null
  location: string
}

export interface MissionPinItem {
  id: string
  label: string
  title: string
  // Null when the contract names no place of the map.
  nodeId: string | null
  bodyId: string | null
  lat: number
  lon: number
  sys: SysId
}

interface BeaconSummary {
  id: string
  kind: string
  fromHandle: string
  location: string
}

export interface StarMapSideProps {
  t: (k: string) => string
  sys: SysId
  hereSys: SysId
  hereBodyName: string | null
  pathLast?: string
  tab: SideTab
  onTabChange: (tab: SideTab) => void
  drive: QuantumDrive
  customStartId: string | null
  onResetCustomStart: () => void
  effectiveStartId: string
  effectiveStartNode: RouteNode | null
  liveStartId: string
  finalDestNode: RouteNode | null
  focusBody: CelestialBody | null
  moonsOfFocus: CelestialBody[]
  visiblePois: MapPoi[]
  query: string
  onQueryChange: (q: string) => void
  svcFilter: ServiceId | null
  onSvcFilterChange: (s: ServiceId | null) => void
  nowMs: number
  routeDests: string[]
  routeLabel: string | null
  routeOptions: RouteOption[]
  activeOpt: RouteOption | null
  routeOptIdx: number
  activeRouteEta: number
  routeDoneIdx: number
  routeSearch: string
  routeSearchHits: RouteSearchHit[]
  routeDangers: DangerPinItem[]
  partyPins: PartyPinItem[]
  beacons: BeaconSummary[]
  missionPins: MissionPinItem[]
  dangerPins: DangerPinItem[]
  markers: CustomMarker[]
  mkName: string
  mkCode: string
  onMkNameChange: (v: string) => void
  onMkCodeChange: (v: string) => void
  onAddMarker: () => void
  onImportMarker: () => void
  onCopyMarkerCode: (code: string) => void
  onDeleteMarker: (id: string) => void
  onOpenBody: (bodyId: string) => void
  onFocusBodyLatLon: (bodyId: string | null, lat: number, lon: number) => void
  onInspectPoi: (poi: MapPoi) => void
  onToggleStartHere: (nodeId: string, label: string) => void
  onPlotRoute: (destIds: string[], title?: string | null, keepView?: boolean) => void
  onAddStop: (nodeId: string) => void
  onRemoveStop: (idx: number) => void
  onView3D: () => void
  onReverse: () => void
  onClear: () => void
  onPickOption: (idx: number, quiet: boolean) => void
  onSetDoneIdx: (idx: number) => void
  onSelectDrive: (name: string) => void
  onSearchChange: (v: string) => void
  onReportDanger: (kind: DangerKind) => void
  onCloseSide: () => void
}

const TABS: Record<SideTab, ComponentType<StarMapSideProps>> = {
  route: StarMapRouteTab,
  places: PlacesTab,
  services: ServicesTab,
  party: PartyTab,
  missions: MissionsTab,
  markers: MarkersTab,
  dangers: DangersTab,
}

const counted = (label: string, n: number) => (n ? `${label} ${n}` : label)

export function StarMapSide(p: StarMapSideProps) {
  const { t } = p
  const Tab = TABS[p.tab]
  const titles: [SideTab, string][] = [
    ['route', p.activeOpt ? `ROUTE (${p.activeOpt.legs.length})` : 'ROUTE'],
    ['places', 'PLACES'],
    ['services', 'SERVICES'],
    ['party', 'GROUP'],
    ['missions', counted('MISSIONS', p.missionPins.length)],
    ['markers', 'MARKERS'],
    ['dangers', counted('DANGERS', p.dangerPins.length)],
  ]
  return (
    <aside className="mp-side">
      <div className="mp-you">
        <div className="mp-you-top">
          <small>{p.customStartId ? t('CUSTOM START') : t('CURRENT POSITION')}</small>
          <div className="mp-you-acts">
            {p.customStartId && (
              <button type="button" className="mp-you-rst" onClick={p.onResetCustomStart}>
                {t('LIVE')}
              </button>
            )}
            <button type="button" className="mp-you-close" onClick={p.onCloseSide} title={t('Hide side panel')} aria-label={t('Hide side panel')}>
              ×
            </button>
          </div>
        </div>
        <strong>{p.effectiveStartNode?.name ?? p.pathLast ?? p.hereBodyName ?? p.sys.toUpperCase()}</strong>
        <span>
          {(p.effectiveStartNode?.sys ?? p.hereSys).toUpperCase()} · {p.drive.name} (S{p.drive.size})
        </span>
      </div>

      <div className="mp-tabs mp-tabs--7">
        {titles.map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            className={`${p.tab === id ? 'is-on' : ''}${id === 'route' && p.activeOpt ? ' is-route-live' : ''}`.trim() || undefined}
            onClick={() => p.onTabChange(id)}
          >
            {t(lbl)}
          </button>
        ))}
      </div>

      <Tab {...p} />
    </aside>
  )
}
