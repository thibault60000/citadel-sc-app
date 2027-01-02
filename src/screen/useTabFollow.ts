import { useEffect, useRef } from 'react'
import { activeTabOf, tabsOf, type Screen, type TabAuto } from '@core/lib/scene'
import type { Stage } from '@core/lib/party'
import type { TelemetryView } from '@core/lib/telemetry'
import { patchScreen, withTab, type PutScreens } from './model'

function contextOf(view: TelemetryView): TabAuto | null {
  if (!view.ship && !view.player) return null
  if (!view.aboard) return 'foot'
  return view.ground ? 'ground' : 'ship'
}

// Follows the player between tabs tied to a context. Other tabs stay put, except when the player enters the game.
export function useTabFollow(screen: Screen | null, view: TelemetryView, put: PutScreens, stage: Stage) {
  const last = useRef<TabAuto | null>(null)
  const outside = stage === 'menu' || stage === 'loading'
  const context = outside ? null : contextOf(view)
  useEffect(() => {
    if (outside) last.current = null
  }, [outside])
  useEffect(() => {
    if (!screen || !context || context === last.current) return
    const entering = last.current === null
    last.current = context
    if (!entering && !activeTabOf(screen).auto) return
    const match = tabsOf(screen).find((tab) => tab.auto === context)
    if (match && match.id !== screen.activeTab) put((all) => patchScreen(all, screen.id, withTab(screen, match.id)))
  }, [context, screen, put])
}
