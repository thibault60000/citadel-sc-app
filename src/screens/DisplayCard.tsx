import { useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Glyph } from '@core/components/cockpit/glyphs'
import { Thumb } from '@core/components/cockpit/ScreenView'
import type { WCtx } from '@core/components/cockpit/widgets'
import type { Screen } from '@core/lib/scene'
import { PanelState, usePanel } from '../panel'
import { monitorOf, patchScreen, replaceScreen, resized, withTab, type Monitor, type PutScreens } from '../screen/model'
import { LiveTabBar } from '../screen/TabBar'
import { Switch, type T } from '../ui'
import { MonitorPick } from './MonitorPick'
import { closeDisplay, openDisplay } from './screenWindows'
import { SizePick } from './SizePick'

export function DisplayCard({
  t,
  c,
  n,
  screen,
  screens,
  monitors,
  onMonitors,
  put,
}: {
  t: T
  c: WCtx
  n: number
  screen: Screen
  screens: Screen[]
  monitors: Monitor[]
  onMonitors: () => void
  put: PutScreens
}) {
  const [drop, setDrop] = useState(false)
  const usb = !!monitorOf(screen, monitors)?.usb
  const status = usePanel(usb)
  const show = (v: boolean) => {
    put((all) => patchScreen(all, screen.id, { shown: v }))
    if (v) openDisplay({ ...screen, shown: v })
    else closeDisplay(screen.id)
  }
  const resize = (w: number, h: number, monitor: string | null) => {
    const next = resized(screen, w, h, monitor)
    put((all) => replaceScreen(all, screen.id, () => next))
    if (screen.shown) openDisplay(next)
  }
  const pickMonitor = (m: Monitor | null) => (m ? resize(m.w, m.h, m.name) : resize(screen.w, screen.h, null))
  const remove = () => {
    closeDisplay(screen.id)
    put((all) => all.filter((x) => x.id !== screen.id))
    setDrop(false)
  }
  return (
    <section className={`scrs-card${screen.shown ? '' : ' is-off'}`}>
      <div className="scrs-card-head">
        <strong className="scrs-name">{t('Screen {n}', { n })}</strong>
        <Switch on={screen.shown} onChange={show} label={screen.shown ? t('Shown') : t('Hidden')} />
      </div>
      <MonitorPick t={t} screen={screen} screens={screens} monitors={monitors} onFocus={onMonitors} onPick={pickMonitor} />
      {!screen.monitor && <SizePick t={t} w={screen.w} h={screen.h} onPick={(w, h) => resize(w, h, null)} />}
      {usb && <PanelState t={t} status={status} />}
      <LiveTabBar t={t} screen={screen} variant="inline" onSelect={(tabId) => put((all) => patchScreen(all, screen.id, withTab(screen, tabId)))} />
      <Thumb screen={screen} c={c} />
      {usb && <Switch on={!!screen.flip} onChange={(v) => put((all) => patchScreen(all, screen.id, { flip: v }))} label={t('Flip the picture')} />}
      <div className="scrs-acts">
        <button className="btn btn--sm" disabled={!screen.shown} onClick={() => void invoke('display_edit', { id: screen.id })}>
          <Glyph name="g-mode" size={14} /> {t(usb ? 'Edit' : 'Edit on screen')}
        </button>
        <div className="grow" />
        {drop ? (
          <button className="btn btn--sm bd-danger" onClick={remove}>
            {t('Remove this screen?')}
          </button>
        ) : (
          <button className="btn btn--ghost btn--sm" onClick={() => setDrop(true)}>
            {t('Remove')}
          </button>
        )}
      </div>
    </section>
  )
}
