// A frame only holds some sections, but each one it holds is complete: a missing key has its proto3 default.
// Sections go stale after 3 seconds. Doors, deaths and respawns are never sent.

export { emptyState, isStale, merge, STALE_MS, type Obj, type Stamped, type TelemetryState } from './telemetry-state'
export {
  ANNUNCIATORS,
  FLIGHT_ASSISTS,
  POWER_SYSTEMS,
  WEAPON_SETTINGS,
  type AnnunciatorId,
  type FlightAssist,
  type Light,
  type PowerSystem,
  type ShipView,
  type TelemetryView,
  type WeaponSetting,
  type WeaponsView,
} from './telemetry-view'
export { isGroundVehicle, scaleFor, shipModel, view, withoutId } from './telemetry-decode'
export { altitudeOf, countermeasure, isLit, RADAR_CEILING, shieldFaces, shipOf, wrap360 } from './telemetry-read'
export { conditions, moments, type Condition, type ConditionId, type Moment } from './telemetry-moments'
export { ACTION_LABELS } from './telemetry-action-labels'
export {
  actionFor,
  answerOf,
  ASSIST_FUNCTIONS,
  bindFunction,
  BLOCKED_ACTIONS,
  groupOf,
  GUNNERY_FUNCTIONS,
  HOLD_MS,
  isAxisAction,
  OPERATOR_MODES,
  readableAction,
  SENSITIVE_ACTIONS,
  SHIP_FUNCTIONS,
  visibleActions,
  type ActionAnswer,
  type ActionGroup,
  type GameAction,
  type ShipFunction,
} from './telemetry-actions'
