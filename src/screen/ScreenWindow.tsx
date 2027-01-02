import { useEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { ArrivalTitle } from '@core/components/cockpit/Arrival'
import { Glyph } from '@core/components/cockpit/glyphs'
import type { Size } from '@core/components/cockpit/scenes'
import { fitIn, ScreenView } from '@core/components/cockpit/ScreenView'
import type { WCtx } from '@core/components/cockpit/widgets'
import { OverlaySocialBanner, useSocial } from '@core/components/cockpit/widgets/social'
import { LANG_INFO } from '@core/i18n/languages'
import { arrivalPrefs } from '@core/lib/arrival'
import { activeTabOf, OVERLAY_ID, tabsOf, type Screen } from '@core/lib/scene'
import { subscribe } from '../events'
import { useHost } from '../host'
import { fmt } from '../instruments'
import { useAsleep, usePanel } from '../panel'
import { useParty } from '../party'
import { useSession } from '../session'
import { APP_NAME, useSettings, useT } from '../store'
import { useShipKeys, useTelemetry } from '../telemetry'
import { Icon } from '../ui'
import { useBundle } from '../useBundle'
import { EditScreen } from './edit/EditScreen'
import { HoldCorners } from './HoldCorners'
import { patchScreen, useScreens, withTab } from './model'
import { LiveTabBar } from './TabBar'
import { useArrival } from './useArrival'
import { useAudioAlerts, useNativeOptions, useOverlayState } from './useOverlay'
import { useSwipeTabs } from './useSwipeTabs'
import { useTabFollow } from './useTabFollow'
import { Waiting, WaitingCard } from './Waiting'

const fold = () => invoke('overlay_set', { expanded: false })

function useWindowSize(): Size {
  const [size, setSize] = useState<Size>(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return size
}

export function ScreenWindow({ id, panel = false }: { id: string; panel?: boolean }) {
  const [s] = useSettings()
  const t = useT()
  const room = useWindowSize()
  const [screens, put] = useScreens()
  const screen = screens.find((x) => x.id === id) ?? null
  const overlay = id === OVERLAY_ID
  const { expanded, hotkey } = useOverlayState(overlay)
  const [arrange, setArrange] = useState(false)
  const bundle = useBundle()
  const sensitive = s.commands && s.sensitive
  const tel = useTelemetry({ enabled: s.telemetry, commands: s.commands, sensitive, passive: true })
  const keys = useShipKeys(tel, s.commands, sensitive)

  useEffect(() => {
    document.documentElement.lang = s.lang
  }, [s.lang])
  useEffect(() => subscribe('screen-edit', () => setArrange(true)), [])
  useEffect(() => {
    if (overlay && !expanded) setArrange(false)
  }, [overlay, expanded])
  const end = useRef(() => {})
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (arrange) end.current()
      else if (overlay) void fold()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [arrange, overlay])

  const status = usePanel(panel)
  const asleep = useAsleep(tel.report?.phase === 'streaming')
  const done = () => {
    setArrange(false)
    if (panel) void invoke('panel_edited', { id })
  }
  end.current = done
  const host = useHost()
  const party = useParty()
  const session = useSession()
  // The widgets come back on a tap, until the player goes somewhere else.
  const stage = party?.stage ?? 'off'
  const [peek, setPeek] = useState(false)
  useEffect(() => setPeek(false), [stage])
  const between = stage === 'menu' || stage === 'loading'
  const waiting = s.menuClock !== false && !peek && (between || (asleep && stage !== 'playing'))
  const arrival = useMemo(() => arrivalPrefs(s.arrival), [s.arrival])
  const [arrived, onArrived] = useArrival(overlay && !!screen?.shown && s.telemetry && arrival.on, arrival, bundle?.places)

  useNativeOptions(overlay)
  useAudioAlerts(overlay, tel.view, party)

  const social = useSocial(
    s.site,
    tel.view.player?.name ?? party?.handle,
    party?.shard ?? tel.view.game?.perf?.shard,
    tel.view.aboard ? tel.view.ship?.name : null,
    tel.view.player?.location?.path.at(-1),
    overlay && s.social !== false,
    host.socialPost,
  )

  useTabFollow(screen, tel.view, put, stage)

  const screenTabs = screen ? tabsOf(screen) : []
  const currentTabId = screen ? activeTabOf(screen).id : 'main'
  const pickTab = (tabId: string) => {
    if (screen) put((all) => patchScreen(all, screen.id, withTab(screen, tabId)))
  }
  const swipe = useSwipeTabs({
    enabled: !!screen && !arrange && !panel && (overlay || !waiting) && (!overlay || expanded),
    tabs: screenTabs,
    activeId: currentTabId,
    onSwitch: pickTab,
  })

  if (!screen || (overlay && !screen.shown)) return null

  const c: WCtx = { t, f: fmt(s.lang), loc: LANG_INFO[s.lang].intl, v: tel.view, bundle, keys, commands: s.commands, tel, party, session, host }
  const setScreen = (next: Screen) =>
    put((all) => patchScreen(all, screen.id, { scene: next.scene, look: next.look, tabs: next.tabs, activeTab: next.activeTab }))
  const leaveHint = hotkey ? t('{key} or Esc to go back to the game', { key: hotkey }) : t('Esc to go back to the game')
  const leave = (main: boolean) => (
    <button className={main ? 'btn btn--sm' : 'btn btn--ghost btn--sm'} onClick={() => void fold()} title={leaveHint}>
      {main && <Glyph name="g-check" size={15} />} {t('Back to the game')}
    </button>
  )

  if (arrange && (!overlay || expanded))
    return <EditScreen c={c} screen={screen} room={room} onScreen={setScreen} onDone={done} extra={overlay ? leave(false) : undefined} />

  const k = fitIn(screen, room)
  const view = (
    <div
      className={`swipe-stage${swipe.dragX ? ' is-dragging' : ''}${swipe.slideDir ? ` is-slide-${swipe.slideDir}` : ''}`}
      style={swipe.dragX ? { transform: `translateX(${swipe.dragX}px)` } : undefined}
    >
      <ScreenView screen={screen} c={c} k={k} />
    </div>
  )
  const swipeCue = swipe.hint && (
    <div className={`swipe-hint swipe-hint--${swipe.hint.side}`} aria-hidden="true">
      {swipe.hint.side === 'left' ? `‹ ${swipe.hint.name}` : `${swipe.hint.name} ›`}
    </div>
  )

  if (panel)
    return (
      <div className={`scn-live scr-window scr-window--display${!!status?.turned !== !!screen.flip ? ' scr-window--turned' : ''}`}>
        {waiting || asleep ? <Waiting t={t} loc={c.loc} stage={stage} party={party} w={screen.w * k} h={screen.h * k} /> : view}
      </div>
    )

  if (!overlay)
    return (
      <div className="scn-live scr-window scr-window--display" onPointerDown={swipe.onPointerDown}>
        {waiting ? <Waiting t={t} loc={c.loc} stage={stage} party={party} w={room.w} h={room.h} onDismiss={() => setPeek(true)} /> : view}
        {swipeCue}
        {!waiting && <LiveTabBar t={t} screen={screen} variant="float" onSelect={pickTab} onEdit={() => setArrange(true)} />}
        <HoldCorners label={t('Hold a finger here for a second to edit this screen')} onHold={() => setArrange(true)} />
      </div>
    )

  const title = arrived && <ArrivalTitle key={arrived.id} show={arrived} prefs={arrival} skin={screen.scene.skin} room={room} t={t} onDone={onArrived} />
  const socialBanner = s.social !== false && (
    <OverlaySocialBanner
      snap={social.snap}
      interactive={expanded}
      t={t}
      onRespondFriend={(id, accept) => void social.act({ action: 'friend_respond', id, accept })}
      onRespondInvite={(id, accept) => void social.act({ action: 'party_respond', id, accept })}
    />
  )
  if (!expanded)
    return (
      <div className="scn-live scr-window scn-live--through">
        {waiting && between ? <WaitingCard t={t} loc={c.loc} stage={stage} party={party} /> : view}
        {title}
        {socialBanner}
      </div>
    )

  return (
    <div className="scn-live scr-window scn-live--hands" onPointerDown={swipe.onPointerDown}>
      {view}
      {swipeCue}
      {title}
      {socialBanner}
      <div className="scn-top">
        <div className="scn-bar">
          <Icon name="i-logo" size={18} className="brand-mark" />
          <strong>{APP_NAME}</strong>
          <LiveTabBar t={t} screen={screen} variant="inline" onSelect={pickTab} />
          {screenTabs.length < 2 && <span className="muted small">{leaveHint}</span>}
          <div className="grow" />
          <button className="btn btn--ghost btn--sm" onClick={() => setArrange(true)}>
            <Glyph name="g-mode" size={15} /> {t('Edit')}
          </button>
          <button className="btn btn--ghost btn--sm" onClick={() => invoke('open_main')}>
            {t('App')}
          </button>
          {leave(true)}
        </div>
      </div>
    </div>
  )
}
