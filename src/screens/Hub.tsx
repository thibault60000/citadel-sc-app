import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { Glyph } from '@core/components/cockpit/glyphs'
import type { DesktopBundle } from '@core/lib/pack'
import { channelInfo, detectGame, loadBundle, type Channel } from '../api'
import { replacementFor } from '../channel'
import { usePassphrase, verdict } from '../cockpit/Passphrase'
import { APP_NAME, useSettings, useT } from '../store'
import { useTelemetry } from '../telemetry'
import { Icon, type IconName, type T } from '../ui'
import { Screens } from './Screens'
import { useScreenWindows } from './screenWindows'
import { Search } from './Search'
import { SettingsScreen } from './Settings'
import { Setup } from './Setup'
import { UpdateBanner } from './Update'

type Tab = 'screens' | 'search' | 'settings'
const TABS: Tab[] = ['screens', 'search', 'settings']

export function Hub() {
  const [s, setS] = useSettings()
  const t = useT()
  // The browser preview opens a given tab with &tab=.
  const [tab, setTab] = useState<Tab>(() => {
    const asked = new URLSearchParams(location.search).get('tab') as Tab | null
    return asked && TABS.includes(asked) ? asked : 'screens'
  })
  const [bundle, setBundle] = useState<DesktopBundle | null>(null)
  const [bundleError, setBundleError] = useState<string | null>(null)
  const [channel, setChannel] = useState<Channel | null>(null)
  const [found, setFound] = useState<Channel[] | null>(null)
  // The global hotkey can be refused (Wayland, another program).
  const [hotkeyOk, setHotkeyOk] = useState(true)
  const tel = useTelemetry({
    enabled: s.telemetry,
    commands: s.commands,
    sensitive: s.commands && s.sensitive,
    channel: s.channel,
    remote: s.telemetryHost,
  })
  useScreenWindows()
  const pass = usePassphrase()
  const [again, setAgain] = useState(false)

  useEffect(() => {
    setBundleError(null)
    loadBundle(s.site, s.lang)
      .then(setBundle)
      .catch((e: Error) => setBundleError(e.message))
  }, [s.site, s.lang])

  const findGame = async () => {
    const list = await detectGame()
    setFound(list)
    const next = replacementFor(s.channel ? await channelInfo(s.channel) : null, list)
    if (next) setS((o) => (o.channel === s.channel ? { ...o, channel: next.dir } : o))
  }
  useEffect(() => {
    void findGame()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Once at launch.
  }, [])
  useEffect(() => {
    if (s.channel) void channelInfo(s.channel).then(setChannel)
    else setChannel(null)
  }, [s.channel])

  useEffect(() => {
    invoke('set_hotkey', { accel: s.hotkey })
      .then(() => setHotkeyOk(true))
      .catch(() => setHotkeyOk(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Once at launch: the settings page registers later changes itself.
  }, [])
  useEffect(() => {
    document.documentElement.lang = s.lang
    void invoke('tray_labels', { name: APP_NAME, open: t('Open Citadel'), overlay: t('Show the overlay'), quit: t('Quit') })
    void getCurrentWindow()
      .setTitle(APP_NAME)
      .catch(() => {})
  }, [s.lang, t])

  if (!pass) return <div className="hub" />
  if (!pass.set || !s.onboarded || again) return <Setup t={t} tel={tel} only={again} onDone={() => setAgain(false)} />

  const items: [Tab, string, IconName][] = [
    ['screens', t('Screens'), 'i-layout'],
    ['search', t('Search'), 'i-search'],
  ]
  const rejected = tel.report?.phase === 'locked' && tel.report.detail === 'rejected'

  return (
    <div className="hub">
      <header className="top">
        <span className="brand">
          <Icon name="i-logo" size={26} className="brand-mark" />
          {APP_NAME}
        </span>
        <nav className="tabs-top">
          {items.map(([id, label, icon]) => (
            <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id} onClick={() => setTab(id)}>
              <Icon name={icon} size={16} />
              {label}
            </button>
          ))}
        </nav>
        <div className="grow" />
        <LinkPill t={t} on={s.telemetry} pass={pass} report={tel.report} onClick={() => setTab('settings')} />
        <button
          className={`top-gear${tab === 'settings' ? ' on' : ''}`}
          aria-current={tab === 'settings'}
          onClick={() => setTab('settings')}
          title={t('Settings')}
          aria-label={t('Settings')}
        >
          <Icon name="i-wrench" size={18} />
        </button>
      </header>
      <main className="view">
        <div className="view-inner">
          {rejected && (
            <div className="banner banner--red">
              <Glyph name="g-key" size={20} />
              <div className="grow">
                <strong>{t('The game refuses the passphrase')}</strong>
                <span className="small">{t('It changed in the game: copy the new one and paste it here.')}</span>
              </div>
              <button className="btn btn--sm" onClick={() => setAgain(true)}>
                {t('Paste the passphrase again')}
              </button>
            </div>
          )}
          <UpdateBanner t={t} />
          {bundleError && !bundle && (
            <p className="note note--red">
              <Icon name="i-alert" size={16} /> {t('Site data unavailable: {msg}', { msg: bundleError })}
            </p>
          )}
          {tab === 'screens' && <Screens t={t} hotkeyOk={hotkeyOk} tel={tel} bundle={bundle} />}
          {tab === 'search' && <Search t={t} bundle={bundle} autoFocus />}
          {tab === 'settings' && <SettingsScreen t={t} tel={tel} channel={channel} found={found} onFind={findGame} bundle={bundle} hotkeyOk={hotkeyOk} />}
        </div>
      </main>
    </div>
  )
}

function LinkPill({
  t,
  on,
  pass,
  report,
  onClick,
}: {
  t: T
  on: boolean
  pass: Parameters<typeof verdict>[0]
  report: Parameters<typeof verdict>[1]
  onClick: () => void
}) {
  const [word, state] = on ? verdict(pass, report) : (['Off', 'plain'] as const)
  return (
    <button className={`pill pill--${state}`} onClick={onClick} title={t('Link to the game')}>
      <i aria-hidden="true" />
      {t(word)}
    </button>
  )
}
