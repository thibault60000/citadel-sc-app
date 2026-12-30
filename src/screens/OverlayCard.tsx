import { invoke } from '@tauri-apps/api/core'
import { Glyph } from '@core/components/cockpit/glyphs'
import { Thumb } from '@core/components/cockpit/ScreenView'
import type { WCtx } from '@core/components/cockpit/widgets'
import type { Screen } from '@core/lib/scene'
import { patchScreen, replaceScreen, resized, withTab, type Monitor, type PutScreens } from '../screen/model'
import { LiveTabBar } from '../screen/TabBar'
import { useSettings } from '../store'
import { Icon, Switch, type T } from '../ui'
import { MonitorPick } from './MonitorPick'

export function OverlayCard({
  t,
  c,
  screen,
  screens,
  monitors,
  onMonitors,
  put,
  hotkeyOk,
}: {
  t: T
  c: WCtx
  screen: Screen
  screens: Screen[]
  monitors: Monitor[]
  onMonitors: () => void
  put: PutScreens
  hotkeyOk: boolean
}) {
  const [s] = useSettings()

  return (
    <section className={`scrs-card scrs-card--overlay${screen.shown ? '' : ' is-off'}`}>
      <div className="scrs-card-head">
        <Switch
          on={screen.shown}
          onChange={(v) => put((all) => patchScreen(all, screen.id, { shown: v }))}
          label={t('Overlay on top of the game')}
          hint={t('The game must run in borderless windowed mode for the overlay to show on top.')}
        />
        {screen.shown && hotkeyOk && <kbd>{s.hotkey}</kbd>}
      </div>
      {screen.shown && (
        <>
          <div className="scrs-card-row">
            {monitors.length > 1 && (
              <MonitorPick
                t={t}
                screen={screen}
                screens={screens}
                monitors={monitors}
                onFocus={onMonitors}
                onPick={(m) => m && put((all) => replaceScreen(all, screen.id, (x) => resized(x, m.w, m.h, m.primary ? null : m.name)))}
              />
            )}
            <div className="grow" />
            <button className="btn btn--sm" onClick={() => void invoke('overlay_edit')}>
              <Glyph name="g-mode" size={15} /> {t('Edit on screen')}
            </button>
          </div>
          <LiveTabBar t={t} screen={screen} variant="inline" onSelect={(tabId) => put((all) => patchScreen(all, screen.id, withTab(screen, tabId)))} />
          <Thumb screen={screen} c={c} />
          {!hotkeyOk && (
            <div className="row">
              <p className="muted small">{t('No hotkey here: the button beside opens the overlay.')}</p>
              <button className="btn btn--sm" onClick={() => invoke('overlay_toggle')}>
                <Icon name="i-layout" size={16} /> {t('Show or hide the overlay')}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
