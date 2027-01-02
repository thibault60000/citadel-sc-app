import type { ReactNode } from 'react'
import type { Placed } from '../../../lib/board'
import type { DesktopBlueprint, DesktopMission, DesktopPlace, DesktopShip } from '../../../lib/pack'
import type { Party } from '../../../lib/party'
import type { SessionEdit, SessionState } from '../../../lib/session'
import type { TelemetryView } from '../../../lib/telemetry'
import type { GlyphName } from '../glyphs'
import type { Fmt } from '../format'
import type { ShipFunction } from '../../../lib/telemetry'
import type { Acts, ShipKey, Telemetry } from '../link'
import type { T } from '../format'

export type WidgetId =
  | 'speed'
  | 'throttle'
  | 'heading'
  | 'altitude'
  | 'g'
  | 'tanks'
  | 'quantum'
  | 'compass'
  | 'altimeter'
  | 'drums'
  | 'recorder'
  | 'guide'
  | 'destination'
  | 'fuelGauges'
  | 'qdrive'
  | 'alarm'
  | 'cautions'
  | 'switches'
  | 'gearLever'
  | 'mode'
  | 'mfd'
  | 'shields'
  | 'shieldMap'
  | 'hull'
  | 'shipHolo'
  | 'lights'
  | 'power'
  | 'keys'
  | 'weapons'
  | 'countermeasures'
  | 'assists'
  | 'gunnery'
  | 'mining'
  | 'salvage'
  | 'scanning'
  | 'shipWheel'
  | 'threatBanner'
  | 'basicsStrip'
  | 'vitals'
  | 'rings'
  | 'cardio'
  | 'quad'
  | 'readout'
  | 'bodyHolo'
  | 'gear'
  | 'env'
  | 'zone'
  | 'headset'
  | 'perf'
  | 'clock'
  | 'value'
  | 'link'
  | 'group'
  | 'friends'
  | 'contract'
  | 'whereami'
  | 'starMap'
  | 'eventLog'
  | 'miningScan'
  | 'refinery'
  | 'serverHealth'
  | 'groundSpeed'
  | 'groundStrip'
  | 'groundArmor'
  | 'groundControls'
  | 'groundMining'
  | 'session'
  | 'wallet'
  | 'ledger'
  | 'history'
  | 'drops'

export type Family = 'flight' | 'ship' | 'ground' | 'person' | 'session'

export interface WCtx {
  t: T
  f: Fmt
  // Intl locale.
  loc: string
  v: TelemetryView
  // Ship data and gear names, keyed by class name.
  bundle: {
    ships?: DesktopShip[]
    gear?: Record<string, string>
    missions?: DesktopMission[]
    blueprints?: DesktopBlueprint[]
    places?: DesktopPlace[]
  } | null
  keys: ShipKey[]
  commands: boolean
  tel?: Telemetry
  party?: Party | null
  // Missing on the website and until the app has sent it.
  session?: SessionState | null
  host: Host
}

// What the host can do for the widgets. The website only has a sample, without keys to press.
export interface Host {
  // Hooks: every widget must call them on each render.
  useShipKeys: (tel: Telemetry, commands: boolean, list: ShipFunction[]) => ShipKey[]
  useActions: (tel: Telemetry, commands: boolean) => Acts
  // The game runs on another PC.
  external: boolean
  // By class name first, then by its path on the site.
  shipBytes: (cls: string | null, path: string | null) => Promise<ArrayBuffer | null>
  bodyUrl: string
  // Marks a blueprint as owned. Missing where the page only reads.
  sessionEdit?: (edit: SessionEdit) => void
  // Resolves to whether the text was copied.
  copy?: (text: string) => Promise<boolean>
  site?: string
  // Native HTTP, since the webview blocks cross-origin requests.
  socialPost?: <T = unknown>(payload: Record<string, unknown>) => Promise<T | null>
  warnPrefs?: { lowFly?: boolean; rrrCheck?: boolean }
  pressKey?: (action: string) => Promise<{ ok: boolean; message: string }>
  sendShowLocation?: () => Promise<{ ok: boolean; message: string }>
  parseCoords?: (text: string) => Promise<[number, number, number] | null>
}

// In screen pixels. The tier picks one of three levels of detail.
export interface Room {
  w: number
  h: number
  wide: boolean
  tall: boolean
  tier: 's' | 'm' | 'l'
}

export interface WidgetDef {
  id: WidgetId
  name: string
  short: string
  glyph: GlyphName
  family: Family
  // In pixels, inside the frame.
  min: [number, number]
  start: [number, number]
  ship?: boolean
  ground?: boolean
  Draw: (p: { c: WCtx; it: Placed; room: Room }) => ReactNode
}
