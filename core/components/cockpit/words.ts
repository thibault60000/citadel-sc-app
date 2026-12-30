import { ACTION_LABELS, readableAction } from '../../lib/telemetry'
import type { T } from './format'

export const actionLabel = (t: T, name: string) => (ACTION_LABELS[name] ? t(ACTION_LABELS[name]) : readableAction(name))
