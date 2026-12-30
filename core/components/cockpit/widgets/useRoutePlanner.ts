import { useEffect, useMemo, useState } from 'react'
import {
  findDangersOnRoute,
  formatDistMkm,
  formatEtaSec,
  planRoutes,
  QT_DRIVES,
  resolveNode,
  routeTimeSec,
  type CelestialBody,
  type MapPoi,
  type QuantumDrive,
  type RouteNode,
} from '../../../lib/mapdata'
import { loadDrive, saveDrive, searchNodes } from './starmapHelpers'
import type { DangerPinItem } from './starmapRouteTab'

interface PlannerInput {
  t: (k: string) => string
  here: { body: CelestialBody | null; poi: MapPoi | null }
  dangerPins: DangerPinItem[]
  toast: (msg: string) => void
  // Called for every new route: with its two ends, or null when the view should stay put.
  onPlotted: (ends: [RouteNode, RouteNode] | null) => void
}

export function useRoutePlanner({ t, here, dangerPins, toast, onPlotted }: PlannerInput) {
  const [drive, setDrive] = useState<QuantumDrive>(loadDrive)
  const [customStartId, setCustomStartId] = useState<string | null>(null)
  const [routeDests, setRouteDests] = useState<string[]>([])
  const [routeLabel, setRouteLabel] = useState<string | null>(null)
  const [routeOptIdx, setRouteOptIdx] = useState(0)
  const [preferQuiet, setPreferQuiet] = useState(false)
  const [routeDoneIdx, setRouteDoneIdx] = useState(-1)
  const [routeSearch, setRouteSearch] = useState('')
  const [riskDismissed, setRiskDismissed] = useState<string | null>(null)

  const liveStartId = here.poi?.id ?? here.body?.id ?? 'crusader'
  const effectiveStartId = customStartId ?? liveStartId
  const effectiveStartNode = useMemo(() => resolveNode(effectiveStartId), [effectiveStartId])
  const finalDestId = routeDests[routeDests.length - 1] ?? null
  const finalDestNode = finalDestId ? resolveNode(finalDestId) : null

  const routeOptions = useMemo(() => (routeDests.length ? planRoutes([effectiveStartId, ...routeDests]) : []), [effectiveStartId, routeDests])
  const activeOpt = routeOptions[Math.min(routeOptIdx, Math.max(0, routeOptions.length - 1))] ?? null
  const activeLegs = useMemo(() => activeOpt?.legs ?? [], [activeOpt])
  const activeRouteEta = useMemo(() => routeTimeSec(activeLegs, drive), [activeLegs, drive])
  const nextLeg = activeLegs[Math.min(Math.max(0, routeDoneIdx + 1), Math.max(0, activeLegs.length - 1))] ?? null
  const routeSearchHits = useMemo(() => searchNodes(routeSearch, t), [routeSearch, t])

  const routeDangers = useMemo(() => findDangersOnRoute(activeLegs, dangerPins), [activeLegs, dangerPins])
  const safeAltIdx = useMemo(() => {
    if (routeOptions.length < 2) return -1
    return routeOptions.findIndex((opt, i) => i !== routeOptIdx && findDangersOnRoute(opt.legs, dangerPins).length === 0)
  }, [routeOptions, routeOptIdx, dangerPins])
  const riskKey = routeDangers.map((d) => d.id).join(',') + '|' + routeOptIdx

  useEffect(() => {
    if (!activeLegs.length || !here.body) return
    const next = activeLegs[routeDoneIdx + 1]
    if (next && !next.cut && (next.b === here.body.id || next.b === here.poi?.id)) setRouteDoneIdx(routeDoneIdx + 1)
  }, [here.body, here.poi, activeLegs, routeDoneIdx])

  const plot = (destIds: string[], title?: string | null, keepView = false) => {
    const stops = destIds.filter(Boolean)
    if (!stops.length) return
    const options = planRoutes([effectiveStartId, ...stops])
    if (!options.length) return toast(t('You’re already at your destination'))
    const [fast, quiet] = options
    const isRisky = (opt: typeof fast) => findDangersOnRoute(opt.legs, dangerPins).length > 0
    const picked = quiet && (preferQuiet || (isRisky(fast) && !isRisky(quiet))) ? 1 : 0
    setRouteDests(stops)
    setRouteLabel(title ?? null)
    setRouteOptIdx(picked)
    setRouteDoneIdx(-1)
    setRiskDismissed(null)
    const end = resolveNode(stops[stops.length - 1])
    onPlotted(!keepView && effectiveStartNode && end ? [effectiveStartNode, end] : null)
    const chosen = options[picked]
    toast(`${t('Route plotted')} · ${formatDistMkm(chosen.totalMkm)} (~${formatEtaSec(routeTimeSec(chosen.legs, drive))})`)
  }

  const clear = () => {
    setRouteDests([])
    setRouteLabel(null)
    setRouteOptIdx(0)
    setRouteDoneIdx(-1)
    setRiskDismissed(null)
  }

  const addStop = (nodeId: string) => {
    if (!nodeId) return
    if (!routeDests.length) plot([nodeId])
    else plot([...routeDests, nodeId], routeLabel, true)
  }

  const removeStop = (idx: number) => {
    const next = routeDests.filter((_, i) => i !== idx)
    if (!next.length) return clear()
    setRouteDests(next)
    setRouteDoneIdx(-1)
  }

  const reverse = () => {
    if (!routeDests.length) return
    setCustomStartId(routeDests[routeDests.length - 1])
    setRouteDests([...routeDests.slice(0, -1).reverse(), effectiveStartId])
    setRouteDoneIdx(-1)
    toast(t('Route reversed'))
  }

  const toggleStartHere = (nodeId: string, label: string) => {
    const clearing = customStartId === nodeId
    setCustomStartId(clearing ? null : nodeId)
    toast(clearing ? t('Start reset to your live position') : `${t('Start set')} : ${label}`)
  }

  const selectDrive = (name: string) => {
    const found = QT_DRIVES.find((d) => d.name === name)
    if (!found) return
    setDrive(found)
    saveDrive(found.name)
  }

  return {
    activeLegs,
    // Named after the props of the stage and the side panel, which both take the whole set.
    shared: {
      drive,
      customStartId,
      liveStartId,
      effectiveStartId,
      effectiveStartNode,
      finalDestId,
      finalDestNode,
      routeDests,
      routeLabel,
      routeOptions,
      routeOptIdx,
      activeOpt,
      activeRouteEta,
      routeDoneIdx,
      nextLeg,
      routeSearch,
      routeSearchHits,
      routeDangers,
      safeAltIdx,
      riskKey,
      riskDismissed,
      onResetCustomStart: () => setCustomStartId(null),
      onToggleStartHere: toggleStartHere,
      onPlotRoute: plot,
      onAddStop: addStop,
      onRemoveStop: removeStop,
      onReverse: reverse,
      onClear: clear,
      onPickOption: (idx: number, quiet: boolean) => {
        setRouteOptIdx(idx)
        setPreferQuiet(quiet)
        setRouteDoneIdx(-1)
      },
      onSetDoneIdx: setRouteDoneIdx,
      onSelectDrive: selectDrive,
      onSearchChange: setRouteSearch,
      onDismissRisk: setRiskDismissed,
    },
  }
}
