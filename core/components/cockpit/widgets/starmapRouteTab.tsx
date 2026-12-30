import {
  findDangersOnRoute,
  formatDistMkm,
  formatEtaSec,
  legTimeSec,
  QT_DRIVES,
  resolveNode,
  routeTimeSec,
  type QuantumDrive,
  type RouteLeg,
  type RouteNode,
  type RouteOption,
  type SysId,
} from '../../../lib/mapdata'

export interface RouteSearchHit {
  id: string
  name: string
  sub: string
  sys: SysId
}

export interface DangerPinItem {
  id: string
  label: string
  bodyId: string | null
  lat: number
  lon: number
  by: string
  kind: string
  location: string
}

interface StarMapRouteTabProps {
  t: (k: string) => string
  sys: SysId
  drive: QuantumDrive
  effectiveStartId: string
  effectiveStartNode: RouteNode | null
  liveStartId: string
  finalDestNode: RouteNode | null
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
  dangerPins: DangerPinItem[]
  onSearchChange: (v: string) => void
  onPlotRoute: (destIds: string[], title?: string | null, keepView?: boolean) => void
  onAddStop: (nodeId: string) => void
  onRemoveStop: (idx: number) => void
  onView3D: () => void
  onReverse: () => void
  onClear: () => void
  onPickOption: (idx: number, quiet: boolean) => void
  onSetDoneIdx: (idx: number) => void
  onSelectDrive: (name: string) => void
}

const QUICK_ROUTES = [
  { id: 'lorville', lbl: 'Lorville (Hurston)' },
  { id: 'new-babbage', lbl: 'New Babbage (microTech)' },
  { id: 'area18', lbl: 'Area18 (ArcCorp)' },
  { id: 'grimhex', lbl: 'Grim HEX (Yela)' },
  { id: 'checkmate', lbl: 'Checkmate Station (Pyro)' },
  { id: 'levski', lbl: 'Levski (Nyx)' },
]

type T = StarMapRouteTabProps['t']

function legTitle(leg: RouteLeg, t: T): string {
  if (leg.jump) return `${t('Jump gate to')} ${resolveNode(leg.b)?.sys.toUpperCase() ?? leg.bName}`
  if (leg.fly) return `${t('Fly to')} ${leg.bName}`
  return `${t(leg.fromDrop && !leg.cut ? 'Then Quantum to' : 'Quantum to')} ${leg.bName}`
}

function legDetail(leg: RouteLeg, drive: QuantumDrive, t: T): string {
  const eta = `~${formatEtaSec(legTimeSec(leg, drive))}`
  if (leg.jump) return `${t('Inter-system jump')} · ${eta}`
  if (leg.cut) return `${t('Exit Quantum at')} ~${formatDistMkm(leg.cut.leftMkm)} ${t('left')} (${formatDistMkm(leg.distMkm)} ${t('traveled')})`
  return `${formatDistMkm(leg.distMkm)} · ${eta}`
}

function SearchHits({ p, prefix = '', onPick }: { p: StarMapRouteTabProps; prefix?: string; onPick: (id: string) => void }) {
  if (!p.routeSearchHits.length) return null
  return (
    <ul className="mp-hits">
      {p.routeSearchHits.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            onClick={() => {
              p.onSearchChange('')
              onPick(h.id)
            }}
          >
            <b>
              {prefix}
              {h.name}
            </b>
            <small>{h.sub}</small>
          </button>
        </li>
      ))}
    </ul>
  )
}

function PlannerForm({ p }: { p: StarMapRouteTabProps }) {
  const { t } = p
  return (
    <>
      <div className="mp-rcard">
        <h2>{t('QUANTUM PLANNER')}</h2>
        <p>
          {t('Departure')} : <b>{p.effectiveStartNode?.name ?? p.liveStartId}</b>
        </p>
        <input
          className="mp-search"
          value={p.routeSearch}
          onChange={(e) => p.onSearchChange(e.target.value)}
          placeholder={t('Destination (planet, station, POI, Pyro…)')}
        />
        <SearchHits p={p} onPick={(id) => p.onPlotRoute([id])} />
      </div>

      <div className="mp-rcard">
        <h3>{t('QUICK ROUTES')}</h3>
        <div className="mp-quick-routes">
          {QUICK_ROUTES.filter((x) => x.id !== p.effectiveStartId).map((q) => (
            <button key={q.id} type="button" onClick={() => p.onPlotRoute([q.id])}>
              <span>→ {q.lbl}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

function PlannedRoute({ p, route }: { p: StarMapRouteTabProps; route: RouteOption }) {
  const { t } = p
  return (
    <>
      <div className="mp-rcard">
        <div className="mp-rcard-head">
          <div>
            <h2>{p.routeLabel ?? `${t('To')} ${p.finalDestNode?.name ?? ''}`}</h2>
            <p>
              {t('From')} <b>{p.effectiveStartNode?.name ?? p.liveStartId}</b>
              {p.routeDests.length > 1 ? ` · ${p.routeDests.length} ${t('stops')}` : ''}
            </p>
          </div>
          <div className="mp-rcard-kpi">
            <b>~{formatEtaSec(p.activeRouteEta)}</b>
            <small>{formatDistMkm(route.totalMkm)}</small>
          </div>
        </div>

        {route.starBlocked && <p className="mp-rwarn">{t('The star blocks the direct path: an intermediate jump will be required in-game.')}</p>}
        {route.hasPyro && <p className="mp-rwarn">{t('Pyro is lawless: prefer the anti-pirate detour.')}</p>}
        {p.routeDangers.length > 0 && (
          <p className="mp-rwarn is-red">
            {t('Active hazard on this route')} : {p.routeDangers[0].label}
          </p>
        )}

        {p.routeDests.length > 1 && (
          <div className="mp-stops">
            {p.routeDests.map((sid, i) => (
              <span key={`${sid}-${i}`} className="mp-stop-chip">
                {i + 1}. {resolveNode(sid)?.name ?? sid}
                <button type="button" onClick={() => p.onRemoveStop(i)} aria-label={t('Remove waypoint')}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="mp-racts">
          <button type="button" onClick={p.onView3D}>
            {t('VIEW IN 3D')}
          </button>
          <button type="button" onClick={p.onReverse}>
            {t('REVERSE')}
          </button>
          <button type="button" className="is-danger" onClick={p.onClear}>
            {t('CLEAR')}
          </button>
        </div>
      </div>

      <div className="mp-ropts">
        {p.routeOptions.map((opt, idx) => {
          const eta = routeTimeSec(opt.legs, p.drive)
          const hits = findDangersOnRoute(opt.legs, p.dangerPins).length
          return (
            <button
              key={opt.key}
              type="button"
              className={`mp-ropt${idx === p.routeOptIdx ? ' is-on' : ''}${opt.key === 'quiet' ? ' is-quiet' : ''}`}
              onClick={() => p.onPickOption(idx, opt.key === 'quiet')}
            >
              <div className="mp-ropt-head">
                <b>{t(opt.title)}</b>
                <i>~{formatEtaSec(eta)}</i>
              </div>
              <small>{opt.notes.map((note) => t(note)).join(' ')}</small>
              {hits > 0 && <em className="mp-ropt-risk">{t('HAZARD ON THIS ROUTE')}</em>}
            </button>
          )
        })}
      </div>

      <div className="mp-steps-wrap">
        <h3>
          {t('WAYPOINTS')} <i>{route.legs.length}</i>
        </h3>
        <ol className="mp-steps">
          {route.legs.map((leg, i) => {
            const done = i <= p.routeDoneIdx
            return (
              <li
                key={`${leg.a}-${leg.b}-${i}`}
                className={`${done ? 'is-done' : ''}${leg.cut ? ' is-cut' : ''}${leg.jump ? ' is-jump' : ''}`.trim() || undefined}
                onClick={() => p.onSetDoneIdx(done ? i - 1 : i)}
              >
                <div className="mp-step-head">
                  <b>{legTitle(leg, t)}</b>
                  {leg.cut && <em className="is-cut">{t('CUT EARLY')}</em>}
                  {leg.jump && <em className="is-jump">{t('TUNNEL')}</em>}
                  {leg.fly && <em>{t('FLT')}</em>}
                </div>
                <small>{legDetail(leg, p.drive, t)}</small>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="mp-rcard mp-addstop">
        <input className="mp-search" value={p.routeSearch} onChange={(e) => p.onSearchChange(e.target.value)} placeholder={t('+ Add intermediate waypoint…')} />
        <SearchHits p={p} prefix="+ " onPick={p.onAddStop} />
      </div>
    </>
  )
}

export function StarMapRouteTab(p: StarMapRouteTabProps) {
  const { t } = p
  return (
    <div className="mp-pane mp-route-pane">
      {p.activeOpt ? <PlannedRoute p={p} route={p.activeOpt} /> : <PlannerForm p={p} />}

      <div className="mp-rcard mp-drive-box">
        <label className="mp-drive-pick">
          <span>{t('QUANTUM DRIVE')}</span>
          <select value={p.drive.name} onChange={(e) => p.onSelectDrive(e.target.value)}>
            {([1, 2, 3] as const).map((sz) => (
              <optgroup key={sz} label={`${t('Size')} ${sz}`}>
                {QT_DRIVES.filter((d) => d.size === sz).map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name} ({Math.round(d.kms / 1000)}k km/s)
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <small>
          {t('Spool')} {p.drive.spool}s · {t('Cooldown')} {p.drive.cool}s · {t('Jump time excluding planet approach')}
        </small>
      </div>
    </div>
  )
}
