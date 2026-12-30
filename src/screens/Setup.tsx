import { useState } from 'react'
import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import { LANG_INFO, LANGS } from '@core/i18n/languages'
import { MAX_DISPLAYS, type Screen } from '@core/lib/scene'
import { GameOptions, PassphraseField, usePassphrase } from '../cockpit/Passphrase'
import { monitorOf, newDisplay, patchScreen, replaceScreen, restarted, useScreens, type Monitor, type PutScreens } from '../screen/model'
import { APP_NAME, useSettings } from '../store'
import type { Telemetry } from '../telemetry'
import { Icon, type T } from '../ui'
import { IdentifyButton, MonitorPick } from './MonitorPick'
import { openDisplay, useMonitors } from './screenWindows'

type Step = 1 | 2 | 3

const STEPS: [Step, GlyphName, string][] = [
  [1, 'g-key', 'Passphrase'],
  [2, 'g-hud', 'Overlay'],
  [3, 'g-full', 'Screens'],
]

// The game's own menu labels.
const MENU_PATH: [GlyphName, string][] = [
  ['g-mode', 'Options'],
  ['g-radio', 'FOIP'],
  ['g-key', 'Game Telemetry Passphrase'],
]

export function Setup({ t, tel, only = false, onDone }: { t: T; tel: Telemetry; only?: boolean; onDone: () => void }) {
  const [s, setS] = useSettings()
  const pass = usePassphrase()
  const [step, setStep] = useState<Step>(1)
  const [screens, put] = useScreens()
  const [monitors] = useMonitors()
  const list = monitors ?? []
  const [overlay, ...displays] = screens

  const finish = () => {
    displays.filter((x) => x.shown).forEach(openDisplay)
    setS((o) => ({ ...o, onboarded: true }))
    onDone()
  }

  const count = (n: number) =>
    put((all) => {
      let next = all.slice(0, 1 + n)
      while (next.length < 1 + n) {
        const d = newDisplay(next, list)
        if (!d) break
        next = [...next, d]
      }
      return next
    })

  const head = (
    <header className="setup-top">
      <span className="setup-brand">
        <Icon name="i-logo" size={26} className="brand-mark" />
        {APP_NAME}
      </span>
      {!only && (
        <ol className="setup-steps" aria-label={t('Steps')}>
          {STEPS.map(([n, glyph, name]) => (
            <li key={n} className={step === n ? 'is-on' : step > n ? 'is-done' : undefined}>
              <Glyph name={step > n ? 'g-check' : glyph} size={15} /> <span>{t(name)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="setup-langs" role="group" aria-label={t('Language')}>
        {LANGS.map((lang) => (
          <button key={lang} aria-pressed={s.lang === lang} onClick={() => setS((o) => ({ ...o, lang }))} title={LANG_INFO[lang].native}>
            {lang.toUpperCase()}
          </button>
        ))}
      </div>
    </header>
  )

  return (
    <div className="setup">
      {head}
      <main className="setup-body">
        {step === 1 && (
          <section className="setup-card">
            <h1>{t('Game passphrase')}</h1>
            <p className="muted">{t('The game protects its telemetry with a passphrase. Copy it from its options, then paste it here.')}</p>
            <ol className="setup-path" aria-label={t('In the game')}>
              {MENU_PATH.map(([g, name]) => (
                <li key={name}>
                  <Glyph name={g} size={22} />
                  <code>{name}</code>
                </li>
              ))}
            </ol>
            <PassphraseField t={t} report={tel.report} autoFocus />
            <details className="more">
              <summary>{t("The game's other settings")}</summary>
              <GameOptions t={t} />
            </details>
            <div className="setup-go">
              <button className="btn" disabled={!pass?.set} onClick={() => (only || s.onboarded ? onDone() : setStep(2))}>
                {t('Continue')} →
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="setup-card">
            <h1>{t('The overlay on top of the game?')}</h1>
            <p className="muted">{t('Your instruments on top of the game, clicks go through. The game must run in borderless windowed mode.')}</p>
            <div className="setup-choice">
              <button aria-pressed={overlay.shown} onClick={() => put((all) => patchScreen(all, overlay.id, { shown: true }))}>
                <Glyph name="g-hud" size={34} />
                <strong>{t('Yes, on top of the game')}</strong>
              </button>
              <button aria-pressed={!overlay.shown} onClick={() => put((all) => patchScreen(all, overlay.id, { shown: false }))}>
                <Glyph name="g-full-exit" size={34} />
                <strong>{t('No')}</strong>
              </button>
            </div>
            {overlay.shown && list.length > 1 && (
              <div className="setup-row">
                <MonitorPick
                  t={t}
                  screen={overlay}
                  screens={screens}
                  monitors={list}
                  onPick={(m) => m && put((all) => replaceScreen(all, overlay.id, (x) => restarted(x, m.w, m.h, m.primary ? null : m.name)))}
                />
                <IdentifyButton t={t} />
              </div>
            )}
            <div className="setup-go">
              <button className="btn btn--ghost" onClick={() => setStep(1)}>
                ← {t('Back')}
              </button>
              <button className="btn" onClick={() => setStep(3)}>
                {t('Continue')} →
              </button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="setup-card">
            <h1>{t('How many extra screens?')}</h1>
            <p className="muted">{t('A second monitor, a touch strip like the Xeneon Edge, a small screen: anything goes.')}</p>
            <div className="setup-count" role="group" aria-label={t('Extra screens')}>
              {Array.from({ length: MAX_DISPLAYS + 1 }, (_, n) => (
                <button key={n} aria-pressed={displays.length === n} onClick={() => count(n)}>
                  {n}
                </button>
              ))}
            </div>
            {displays.map((x, i) => (
              <DisplayPick key={x.id} t={t} n={i + 1} screen={x} screens={screens} monitors={list} put={put} />
            ))}
            {displays.length > 0 && list.length > 1 && <IdentifyButton t={t} />}
            <div className="setup-go">
              <button className="btn btn--ghost" onClick={() => setStep(2)}>
                ← {t('Back')}
              </button>
              <button className="btn" onClick={finish}>
                <Glyph name="g-check" size={16} /> {t('Finish')}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

function DisplayPick({ t, n, screen, screens, monitors, put }: { t: T; n: number; screen: Screen; screens: Screen[]; monitors: Monitor[]; put: PutScreens }) {
  const m = monitorOf(screen, monitors)
  return (
    <div className="setup-row">
      <strong className="scrs-name">{t('Screen {n}', { n })}</strong>
      <MonitorPick
        t={t}
        screen={screen}
        screens={screens}
        monitors={monitors}
        onPick={(p) => put((all) => replaceScreen(all, screen.id, (x) => (p ? restarted(x, p.w, p.h, p.name) : { ...x, monitor: null })))}
      />
      <span className="muted small mono">{m ? `${m.w} × ${m.h}` : `${screen.w} × ${screen.h}`}</span>
    </div>
  )
}
