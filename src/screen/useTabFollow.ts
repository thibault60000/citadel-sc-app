import { useEffect, useRef } from 'react'
import { activeTabOf, tabsOf, type Screen, type TabAuto } from '@core/lib/scene'
import type { TelemetryView } from '@core/lib/telemetry'
import { patchScreen, withTab, type PutScreens } from './model'

function contextOf(view: TelemetryView): TabAuto | null {
  if (!view.ship && !view.player) return null
  if (!view.aboard) return 'foot'
  return view.ground ? 'ground' : 'ship'
}

// Follows the player between tabs tied to a context. Other tabs stay put.
export function useTabFollow(screen: Screen | null, view: TelemetryView, put: PutScreens) {
  const last = useRef<TabAuto | null>(null)
  const context = contextOf(view)
  useEffect(() => {
    if (!screen || !context || context === last.current) return
    last.current = context
    if (!activeTabOf(screen).auto) return
    const match = tabsOf(screen).find((tab) => tab.auto === context)
    if (match && match.id !== screen.activeTab) put((all) => patchScreen(all, screen.id, withTab(screen, match.id)))
  }, [context, screen, put])
}
