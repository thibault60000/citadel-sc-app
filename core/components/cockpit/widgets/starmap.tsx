import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BODIES,
  decodeMarkerCode,
  findBody,
  findPoi,
  locationOf,
  resolveLocation,
  xyzToLatLon,
  type CustomMarker,
  type MapPoi,
  type ServiceId,
  type SysId,
} from '../../../lib/mapdata'
import { shipOf } from '../../../lib/telemetry'
import { useSocial } from './socialStore'
import { createStarMap3D, type MapMarkerPin, type StarMapController } from './starmap3d'
import {
  buildDangerPins,
  buildMissionPins,
  buildPartyPins,
  DEFAULT_FILTERS,
  filterVisiblePois,
  loadMarkers,
  loadSideOpen,
  saveMarkers,
  saveSideOpen,
} from './starmapHelpers'
import { StarMapSide, type DangerKind, type SideTab } from './starmapSide'
import { StarMapStage, type MapFilters } from './starmapStageHud'
import type { Room, WCtx } from './types'
import { useRoutePlanner } from './useRoutePlanner'

export function StarMap({ c, room }: { c: WCtx; room: Room }) {
  const locPath = c.v.player?.location?.path
  const path = useMemo(() => locPath ?? [], [locPath])
  const armistice = c.v.player?.location?.armistice ?? false
  const here = useMemo(() => locationOf({ path, armistice }), [path, armistice])
  const qtDest = useMemo(() => {
    const dst = c.v.ship?.quantum?.destination ?? c.party?.navTarget
    return dst ? resolveLocation([dst]) : null
  }, [c.v.ship?.quantum?.destination, c.party?.navTarget])

  const autoSide = room.w >= 820 && room.h >= 340
  const openGlobe = room.w >= 460 && room.h >= 240
  const [sysPick, setSysPick] = useState<SysId | null>(null)
  const [focusBodyId, setFocusBodyId] = useState<string | null>(() => (openGlobe ? (here.body?.id ?? 'crusader') : null))
  const [focusStationId, setFocusStationId] = useState<string | null>(null)
  const [userNavigated, setUserNavigated] = useState(false)
  const [sideOpen, setSideOpen] = useState<boolean>(() => autoSide && loadSideOpen(autoSide))
  const [sideOverride, setSideOverride] = useState<boolean | null>(null)
  const effectiveSide = sideOverride ?? (room.w >= 680 && sideOpen)
  const toggleSide = (next?: boolean) => {
    const v = next ?? !effectiveSide
    setSideOverride(v)
    setSideOpen(v)
    if (room.w >= 680) saveSideOpen(v)
  }
  const [tab, setTab] = useState<SideTab>('places')
  const [query, setQuery] = useState('')
  const [svcFilter, setSvcFilter] = useState<ServiceId | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [filters, setFilters] = useState<MapFilters>(DEFAULT_FILTERS)

  const [hereLatLon, setHereLatLon] = useState<{ lat: number; lon: number } | null>(null)
  const [markers, setMarkers] = useState<CustomMarker[]>(loadMarkers)
  const [mkName, setMkName] = useState('')
  const [mkCode, setMkCode] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [pins, setPins] = useState<MapMarkerPin[]>([])
  const [ready, setReady] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pinsRef = useRef<HTMLDivElement>(null)
  const ctrlRef = useRef<StarMapController | null>(null)

  const handle = c.v.player?.name ?? c.party?.handle ?? 'Pilot'
  const shard = c.party?.shard ?? c.v.game?.perf?.shard ?? null
  const social = useSocial(c.host.site, handle, shard, shipOf(c.v)?.name, path.at(-1), !!c.host.site, c.host.socialPost)

  useEffect(() => {
    if (!userNavigated && openGlobe && here.body && focusBodyId !== here.body.id) {
      setFocusBodyId(here.body.id)
    }
  }, [openGlobe, here.body, focusBodyId, userNavigated])

  const focusStation = findPoi(focusStationId)
  const focusBody = findBody(focusBodyId)
  const sys: SysId = sysPick ?? focusStation?.sys ?? focusBody?.sys ?? here.sys
  const stationParentBody = findBody(focusStation?.body)
  const parentPlanet = findBody(focusBody?.parent)
  const moonsOfFocus = focusBody ? BODIES.filter((b) => b.parent === focusBody.id) : []
  const inQt = c.v.ship?.quantum?.state === 'traveling'

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800)
  }

  const partyPins = useMemo(() => buildPartyPins(social.snap.friends), [social.snap.friends])
  const missionPins = useMemo(() => buildMissionPins(c.v.player?.contract, c.party?.contracts, here.sys), [c.v.player?.contract, c.party?.contracts, here.sys])
  const dangerPins = useMemo(() => buildDangerPins(social.snap.dangers, here.body?.id ?? null), [social.snap.dangers, here.body])

  const planner = useRoutePlanner({
    t: c.t,
    here,
    dangerPins,
    toast: showToast,
    onPlotted: (ends) => {
      if (sideOpen) setTab('route')
      if (!ends) return
      const [start, end] = ends
      setUserNavigated(true)
      setFocusStationId(null)
      setSysPick(start.sys)
      if (start.sys !== end.sys || start.planetId !== end.planetId) setFocusBodyId(null)
      else if (end.bodyId) setFocusBodyId(end.bodyId)
    },
  })
  const { activeLegs } = planner
  const { routeDoneIdx, finalDestId } = planner.shared

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    let dead = false
    void createStarMap3D(el, pinsRef.current, (nextPins) => {
      if (!dead) setPins(nextPins)
    }).then((ctrl) => {
      if (dead) ctrl?.dispose()
      else {
        ctrlRef.current = ctrl
        setReady(!!ctrl)
      }
    })
    return () => {
      dead = true
      ctrlRef.current?.dispose()
      ctrlRef.current = null
    }
  }, [])

  useEffect(() => {
    ctrlRef.current?.setInput({
      sys,
      site: c.host.site,
      focusBodyId,
      focusStationId,
      hereBodyId: here.body?.id ?? null,
      hereLatLon,
      herePoiId: here.poi?.id ?? null,
      targetBodyId: qtDest?.body?.id ?? null,
      targetPoiId: finalDestId ?? qtDest?.poi?.id ?? null,
      routeLegs: activeLegs,
      routeDoneIdx,
      inQt,
      filters,
      partyPins,
      missionPins,
      customMarkers: markers,
      dangerPins,
    })
  }, [
    sys,
    c.host.site,
    focusBodyId,
    focusStationId,
    here.body,
    here.poi,
    ready,
    hereLatLon,
    qtDest,
    finalDestId,
    activeLegs,
    routeDoneIdx,
    inQt,
    filters,
    partyPins,
    missionPins,
    markers,
    dangerPins,
  ])

  // Turns the globe to the player. Runs after setInput, which resets the camera when the body changes.
  useEffect(() => {
    const poi = here.poi
    if (!ready || userNavigated || !poi || poi.body !== focusBodyId || poi.lat === undefined || poi.lon === undefined) return
    ctrlRef.current?.focusLatLon(poi.lat, poi.lon)
  }, [ready, userNavigated, here.poi, focusBodyId])

  const visiblePois = useMemo(() => filterVisiblePois(query, focusBody?.id ?? null, sys), [query, focusBody, sys])

  const goView = (nextSys: SysId | null, nextBody: string | null, nextStation: string | null = null) => {
    setUserNavigated(true)
    setFocusStationId(nextStation)
    if (nextSys) setSysPick(nextSys)
    setFocusBodyId(nextBody)
  }

  const openBody = (bodyId: string) => {
    const b = findBody(bodyId)
    if (b && b.kind !== 'star') goView(b.sys, b.id)
  }

  const focusBodyLatLon = (bodyId: string | null, lat: number, lon: number) => {
    if (bodyId) openBody(bodyId)
    setTimeout(() => ctrlRef.current?.focusLatLon(lat, lon), 60)
  }

  const openStation3D = (poi: MapPoi) => goView(poi.sys, poi.body, poi.id)

  const inspectPoi = (poi: MapPoi) => {
    const has3D = poi.kind === 'station' || poi.kind === 'gate' || poi.kind === 'commarray' || (poi.kind === 'wreck' && Boolean(poi.orbitAlt))
    if (has3D) return openStation3D(poi)
    if (poi.body) {
      openBody(poi.body)
      if (poi.lat !== undefined && poi.lon !== undefined) setTimeout(() => ctrlRef.current?.focusLatLon(poi.lat!, poi.lon!), 60)
      return
    }
    goView(poi.sys, null)
  }

  const findMe = () => {
    goView(here.sys, here.body?.id ?? null)
    const ll = hereLatLon ?? (here.poi?.lat !== undefined && here.poi?.lon !== undefined ? { lat: here.poi.lat, lon: here.poi.lon } : null)
    if (here.body && ll) setTimeout(() => ctrlRef.current?.focusLatLon(ll.lat, ll.lon), 60)
    ctrlRef.current?.resetView()
  }

  const zoomOut = () => goView(null, focusStation ? focusStation.body : (focusBody?.parent ?? null))

  const grabShowLocation = async () => {
    await c.host.sendShowLocation?.()
    showToast(c.t('Position ping sent…'))
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      setTimeout(async () => {
        try {
          const parsed = await c.host.parseCoords?.(await navigator.clipboard.readText())
          if (parsed) {
            const ll = xyzToLatLon(parsed[0], parsed[1], parsed[2])
            setHereLatLon({ lat: ll.lat, lon: ll.lon })
            if (here.body) setFocusBodyId(here.body.id)
            setTimeout(() => ctrlRef.current?.focusLatLon(ll.lat, ll.lon), 80)
            showToast(`${c.t('Projected position')} : ${ll.lat.toFixed(1)}°, ${ll.lon.toFixed(1)}°`)
          }
        } catch {
          // Clipboard access was denied.
        }
      }, 900)
    }
  }

  const updateMarkers = (next: CustomMarker[]) => {
    setMarkers(next)
    saveMarkers(next)
  }

  const addCustomMarker = () => {
    const m: CustomMarker = {
      id: `mk-${Date.now()}`,
      name: mkName.trim() || `${c.t('Waypoint')} ${markers.length + 1}`,
      note: path.at(-1) ?? '',
      sys,
      body: focusBody?.id ?? here.body?.id ?? 'hurston',
      lat: hereLatLon?.lat ?? Math.round((Math.random() * 60 - 30) * 10) / 10,
      lon: hereLatLon?.lon ?? Math.round((Math.random() * 120 - 60) * 10) / 10,
      at: Date.now(),
    }
    updateMarkers([m, ...markers].slice(0, 30))
    setMkName('')
    showToast(c.t('Marker added to globe'))
  }

  const importMarker = () => {
    const dec = decodeMarkerCode(mkCode)
    if (!dec) return showToast(c.t('Invalid marker code'))
    const m: CustomMarker = { ...dec, id: `mk-${Date.now()}`, at: Date.now() }
    updateMarkers([m, ...markers].slice(0, 30))
    setMkCode('')
    focusBodyLatLon(m.body, m.lat, m.lon)
    showToast(`${c.t('Marker imported')} : ${m.name}`)
  }

  const reportDangerHere = async (kind: DangerKind) => {
    const loc = path.at(-1) ?? focusBody?.name ?? sys.toUpperCase()
    await social.act({ action: 'danger_report', kind, location: loc })
    showToast(`${c.t('Hazard reported')} : ${loc}`)
  }

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className={`wd-map3d${effectiveSide ? ' has-side' : ''}${inQt ? ' is-qt' : ''}`}>
      <StarMapStage
        {...planner.shared}
        t={c.t}
        room={room}
        sys={sys}
        sideOpen={effectiveSide}
        focusBody={focusBody}
        herePoiName={focusBody && here.poi?.body === focusBody.id ? here.poi.name : null}
        focusStation={focusStation}
        stationParentBody={stationParentBody}
        parentPlanet={parentPlanet}
        filtersOpen={filtersOpen}
        filters={filters}
        pins={pins}
        toast={toast}
        canvasRef={canvasRef}
        pinsRef={pinsRef}
        onResetToSystem={(sysId) => goView(sysId ?? null, null)}
        onOpenBody={openBody}
        onOpenStation3D={openStation3D}
        onToggleSide={() => toggleSide()}
        onOpenRouteTab={() => {
          toggleSide(true)
          setTab('route')
        }}
        onZoomOut={zoomOut}
        onClearRoute={planner.shared.onClear}
        onToggleFiltersOpen={() => setFiltersOpen((o) => !o)}
        onToggleFilter={(k) => setFilters((f) => ({ ...f, [k]: !f[k] }))}
        onReportDanger={() => void reportDangerHere('pirates')}
        onGrabShowLocation={() => void grabShowLocation()}
        onFindMe={findMe}
        onPressKey={(a) => void c.host.pressKey?.(a)}
      />
      {effectiveSide && (
        <StarMapSide
          {...planner.shared}
          t={c.t}
          sys={sys}
          hereSys={here.sys}
          hereBodyName={here.poi?.name ?? here.body?.name ?? null}
          pathLast={path.at(-1)}
          tab={tab}
          onTabChange={setTab}
          focusBody={focusBody}
          moonsOfFocus={moonsOfFocus}
          visiblePois={visiblePois}
          query={query}
          onQueryChange={setQuery}
          svcFilter={svcFilter}
          onSvcFilterChange={setSvcFilter}
          nowMs={nowMs}
          partyPins={partyPins}
          beacons={social.snap.beacons}
          missionPins={missionPins}
          dangerPins={dangerPins}
          markers={markers}
          mkName={mkName}
          mkCode={mkCode}
          onMkNameChange={setMkName}
          onMkCodeChange={setMkCode}
          onAddMarker={addCustomMarker}
          onImportMarker={importMarker}
          onCopyMarkerCode={(code) => {
            void c.host.copy?.(code)
            showToast(c.t('Marker code copied!'))
          }}
          onDeleteMarker={(id) => updateMarkers(markers.filter((x) => x.id !== id))}
          onOpenBody={openBody}
          onFocusBodyLatLon={focusBodyLatLon}
          onInspectPoi={inspectPoi}
          onView3D={() => goView(planner.shared.effectiveStartNode?.sys ?? sys, null)}
          onReportDanger={(k) => void reportDangerHere(k)}
          onCloseSide={() => toggleSide(false)}
        />
      )}
    </div>
  )
}
