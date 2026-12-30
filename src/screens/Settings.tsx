import { useEffect, useState } from 'react'
import { getVersion } from '@tauri-apps/api/app'
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart'
import { Glyph } from '@core/components/cockpit/glyphs'
import { LANG_INFO, LANGS } from '@core/i18n/languages'
import type { DesktopBundle } from '@core/lib/pack'
import type { Channel } from '../api'
import { PassphraseField } from '../cockpit/Passphrase'
import { APP_NAME, useSettings } from '../store'
import type { Telemetry } from '../telemetry'
import { Icon, PageHead, Switch, type T } from '../ui'
import { GameSection } from './settings/GameSection'
import { HotkeyField } from './settings/HotkeyField'
import { LinkCheck } from './settings/LinkCheck'
import { UpdateCheck } from './settings/UpdateCheck'
import { LINUX } from './Update'

export function SettingsScreen({
  t,
  channel,
  found,
  onFind,
  bundle,
  tel,
  hotkeyOk,
}: {
  t: T
  channel: Channel | null
  found: Channel[] | null
  onFind: () => void
  bundle: DesktopBundle | null
  tel: Telemetry
  // The global hotkey can be refused (Wayland).
  hotkeyOk: boolean
}) {
  const [s, setS] = useSettings()
  const [auto, setAuto] = useState<boolean | null>(null)
  const [version, setVersion] = useState('')

  useEffect(() => {
    isEnabled()
      .then(setAuto)
      .catch(() => setAuto(null))
    void getVersion().then(setVersion)
  }, [])

  const setAutostart = async (on: boolean) => {
    try {
      await (on ? enable() : disable())
      setAuto(await isEnabled())
    } catch {
      setAuto(await isEnabled().catch(() => null))
    }
  }

  return (
    <div className="screen">
      <PageHead
        icon="i-wrench"
        eyebrow={t('Citadel MFD')}
        title={t('Settings')}
        lead={t('The passphrase, the game, commands, the hotkey, startup and language.')}
      />

      <div className="settings">
        <section className="panel block">
          <h2>
            <Glyph name="g-key" size={18} /> {t('Game passphrase')}
          </h2>
          <small className="muted">{t('In the game: Options, FOIP section, “Game Telemetry Passphrase”.')}</small>
          <PassphraseField t={t} report={tel.report} />
        </section>

        <GameSection t={t} channel={channel} found={found} onFind={onFind} />

        <section className="panel block">
          <h2>
            <Glyph name="g-hand" size={18} /> {t('Commands to the game')}
          </h2>
          <Switch
            on={s.commands}
            disabled={!s.telemetry}
            onChange={(v) => setS((o) => ({ ...o, commands: v }))}
            label={t('Ship commands')}
            hint={t('Gear, headlights, modes, power, emotes… sent to the game when you click, never on their own.')}
          />
          <Switch
            on={s.sensitive}
            disabled={!s.telemetry || !s.commands}
            onChange={(v) => setS((o) => ({ ...o, sensitive: v }))}
            label={t('Show heavy actions')}
            hint={t('Eject, emergency exit, full shutdown, doors: hold to fire. Self-destruct is never offered.')}
          />
          <Switch
            on={!!s.keybinds}
            onChange={(v) => setS((o) => ({ ...o, keybinds: v }))}
            label={t('Keybinds & Com-Links (Stream Deck style)')}
            hint={t('Optional (Windows): sends your own in-game keybinds (ATC, hail, ping, doors, /showlocation), only while the game is in the foreground.')}
          />
        </section>

        <section className="panel block">
          <h2>
            <Glyph name="g-voice" size={18} /> {t('Voice alerts & warnings')}
          </h2>
          <Switch
            on={s.voice?.enabled !== false}
            onChange={(enabled) => setS((o) => ({ ...o, voice: { ...o.voice, enabled } }))}
            label={t('Sound and voice alerts')}
            hint={t('Missile, pull up, terrain, shields down, helmet / O₂, gear down in flight, BDL overdose.')}
          />
          <Switch
            on={!!s.voice?.lowFly}
            onChange={(lowFly) => setS((o) => ({ ...o, voice: { ...o.voice, lowFly } }))}
            label={t('Low flying mode')}
            hint={t('Mutes the terrain and pull-up alerts while flying close to the ground.')}
          />
          <Switch
            on={s.voice?.rrrCheck !== false}
            onChange={(rrrCheck) => setS((o) => ({ ...o, voice: { ...o.voice, rrrCheck } }))}
            label={t('RRR reminder (Repair · Rearm · Refuel)')}
            hint={t('Reminds you on landing, or after an ATC call in an armistice zone.')}
          />
        </section>

        <section className="panel block">
          <h2>
            <Glyph name="g-friends" size={18} /> {t('Social, privacy & lock')}
          </h2>
          <Switch
            on={s.social !== false}
            onChange={(social) => setS((o) => ({ ...o, social }))}
            label={t('Friends, invites & in-game banners')}
            hint={t('Syncs your friend code, requests, invites and the distress beacons on your server.')}
          />
          <Switch
            on={!!s.hideCapture}
            onChange={(hideCapture) => setS((o) => ({ ...o, hideCapture }))}
            label={t('Hide from screen capture (OBS)')}
            hint={t('Keeps OBS and Discord from capturing the overlay and the extra screens (Windows).')}
          />
          <Switch
            on={!!s.cockpitLock}
            onChange={(cockpitLock) => setS((o) => ({ ...o, cockpitLock }))}
            label={t('Lock the cursor to the main screen')}
            hint={t('Keeps the mouse from slipping onto your MFD screens in a fight.')}
          />
        </section>

        <section className="panel block">
          <h2>
            <Glyph name="g-hud" size={18} /> {t('Overlay hotkey')}
          </h2>
          {hotkeyOk ? <HotkeyField t={t} /> : <p className="muted small">{t('Hotkey unavailable here: the button on the Screens page opens the overlay.')}</p>}
        </section>

        <section className="panel block">
          <h2>
            <Icon name="i-home" size={18} /> {t('Startup')}
          </h2>
          <Switch
            on={!!auto}
            disabled={auto === null}
            onChange={setAutostart}
            label={LINUX ? t('Launch Citadel when the session opens') : t('Launch Citadel with Windows')}
            hint={t('It starts quietly in the notification area, with the overlay and your screens.')}
          />
        </section>

        <section className="panel block">
          <h2>
            <Icon name="i-globe" size={18} /> {t('Language')}
          </h2>
          <div className="langs">
            {LANGS.map((lang) => (
              <button key={lang} className="tab" aria-current={s.lang === lang} onClick={() => setS((o) => ({ ...o, lang }))}>
                {LANG_INFO[lang].native}
              </button>
            ))}
          </div>
          <p className="muted small">{t('The language of the app, the search and the sheets.')}</p>
        </section>

        <section className="panel block block--wide">
          <h2>
            <Icon name="i-help" size={18} /> {t('About')}
          </h2>
          <p className="muted small">
            {APP_NAME} {version}
            {bundle ? ` · ${t('data {v}', { v: bundle.version })}` : ''}
          </p>
          <UpdateCheck t={t} mine={version} />
          <p className="muted small">
            {t('The app never touches the running game: it reads its local telemetry and only writes the telemetry lines of its user.cfg.')}
          </p>
          <details className="more">
            <summary>{t('Advanced')}</summary>
            <Switch
              on={s.telemetry}
              onChange={(v) => setS((o) => ({ ...o, telemetry: v }))}
              label={t('Read the game’s telemetry')}
              hint={t(
                'The overlay and your screens follow your character and your ship live, through the game’s local service (127.0.0.1:2942). Nothing leaves your PC.',
              )}
            />
            <label className="field">
              <span className="label">{t('Website')}</span>
              <select value={s.site} onChange={(e) => setS((o) => ({ ...o, site: e.target.value }))}>
                <option value="https://www.citadelsc.com">citadelsc.com</option>
                <option value="http://localhost:3000">localhost:3000 (dev)</option>
              </select>
            </label>
            <LinkCheck t={t} tel={tel} channel={channel} />
          </details>
        </section>
      </div>
    </div>
  )
}
