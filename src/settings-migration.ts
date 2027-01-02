import { templateFor } from '@core/components/cockpit/scenes'
import { MAX_TABS, screensFrom, type Screen } from '@core/lib/scene'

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

// Only screens still on the default tabs get the Stats tab: others were arranged by hand.
function withStats(screen: Screen): Screen {
  const { tabs } = screen
  const has = (id: string) => !!tabs?.some((x) => x.id === id)
  if (!tabs || !has('ship') || !has('social') || has('stats') || tabs.length >= MAX_TABS) return screen
  const scene = templateFor('stats', { w: screen.w, h: screen.h }, screen.scene.cols)
  return { ...screen, tabs: [...tabs, { id: 'stats', name: 'Stats', scene: { ...scene, skin: screen.scene.skin } }] }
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
  if (!next.statsTab) {
    if (Array.isArray(next.screens)) next.screens = (next.screens as Screen[]).map((x) => (x?.scene ? withStats(x) : x))
    next.statsTab = true
  }
  return next
}
