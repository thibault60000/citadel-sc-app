import { screensFrom } from '@core/lib/scene'

export const LAYOUT_VERSION = 3

// Settings from before 1.0, converted to `screens` or dropped.
const REMOVED_KEYS = [
  'overlay',
  'overlayScene',
  'displays',
  'tab',
  'tags',
  'brief',
  'briefLang',
  'glyphs',
  'help',
  'bubbleKey',
  'journalPeriod',
  'telemetryDemo',
  'overlayFormat',
  'overlayEdge',
  'overlayBlocks',
  'overlayOpacity',
  'overlayWidgets',
  'overlayBoard',
  'dashboard',
  'boards',
  'boardAuto',
]

function withoutLayout(screen: unknown): unknown {
  if (!screen || typeof screen !== 'object') return screen
  const { scene: _scene, tabs: _tabs, activeTab: _activeTab, ...rest } = screen as Record<string, unknown>
  return rest
}

export function migrateSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...raw }
  if (REMOVED_KEYS.some((key) => key in raw)) {
    if (!('onboarded' in raw)) next.onboarded = true
    if (!('screens' in raw))
      next.screens = screensFrom({
        overlay: 'overlay' in raw ? raw.overlay : raw.overlayFormat === 'free',
        overlayScene: raw.overlayScene,
        displays: raw.displays,
      })
    for (const key of REMOVED_KEYS) delete next[key]
  }
  // Older single-scene screens restart from the default tabs, keeping their monitor and look.
  if (next.layoutVersion !== LAYOUT_VERSION) {
    if (Array.isArray(next.screens)) next.screens = next.screens.map(withoutLayout)
    next.layoutVersion = LAYOUT_VERSION
  }
  return next
}
