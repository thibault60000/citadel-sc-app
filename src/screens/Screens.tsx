import { useState } from 'react'
import type { WCtx } from '@core/components/cockpit/widgets'
import { LANG_INFO } from '@core/i18n/languages'
import type { DesktopBundle } from '@core/lib/pack'
import { MAX_DISPLAYS } from '@core/lib/scene'
import { useHost } from '../host'
import { fmt } from '../instruments'
import { useParty } from '../party'
import { newDisplay, useScreens } from '../screen/model'
import { useSession } from '../session'
import { useSettings } from '../store'
import { useShipKeys, type Telemetry } from '../telemetry'
import { PageHead, Switch, type T } from '../ui'
import { ArrivalCard } from './ArrivalCard'
import { DisplayCard } from './DisplayCard'
import { IdentifyButton } from './MonitorPick'
import { ObsCard } from './ObsCard'
import { OverlayCard } from './OverlayCard'
import { Phones } from './Phones'
import { PhoneStudio } from './PhoneStudio'
import { openDisplay, useMonitors } from './screenWindows'

export function Screens({ t, hotkeyOk, tel, bundle }: { t: T; hotkeyOk: boolean; tel: Telemetry; bundle: DesktopBundle | null }) {
  const [s, setS] = useSettings()
  const [screens, put] = useScreens()
  const [monitors, reload] = useMonitors()
  const keys = useShipKeys(tel, s.commands, s.commands && s.sensitive)
  const host = useHost()
  const party = useParty()
  const session = useSession()
  const c: WCtx = { t, f: fmt(s.lang), loc: LANG_INFO[s.lang].intl, v: tel.view, bundle, keys, commands: s.commands, tel, party, session, host }
  const [overlay, ...displays] = screens
  const list = monitors ?? []

  const [phone, setPhone] = useState<string | null>(null)
  if (phone) return <PhoneStudio t={t} c={c} id={phone} onClose={() => setPhone(null)} />

  const add = (custom?: { w: number; h: number }) => {
    const display = newDisplay(screens, list, custom)
    if (!display) return
    put((all) => [...all, display])
    openDisplay(display)
  }

  return (
    <div className="screen">
      <PageHead
        icon="i-layout"
        tone="blue"
        eyebrow={t('In game')}
        title={t('Screens')}
        lead={t('The overlay on top of the game, up to four more screens, and your phone.')}
      >
        {list.length > 1 && <IdentifyButton t={t} />}
      </PageHead>

      <div className="scrs">
        <OverlayCard t={t} c={c} screen={overlay} screens={screens} monitors={list} onMonitors={reload} put={put} hotkeyOk={hotkeyOk} />
        <ArrivalCard t={t} bundle={bundle} overlay={overlay.shown} skin={overlay.scene.skin} />

        <div className="scrs-head">
          <p className="label">{t('Extra screens')}</p>
          <span className="muted small mono">
            {displays.length} / {MAX_DISPLAYS}
          </span>
          <div className="grow" />
          <button className="btn btn--ghost btn--sm" onClick={() => add({ w: 1280, h: 720 })} disabled={displays.length >= MAX_DISPLAYS}>
            + {t('Custom window')}
          </button>
          <button className="btn btn--sm" onClick={() => add()} disabled={displays.length >= MAX_DISPLAYS}>
            + {t('Add a screen')}
          </button>
        </div>
        {displays.length === 0 ? (
          <button className="scrs-empty" onClick={() => add()}>
            <span className="scrs-strip" aria-hidden="true" />
            <strong>{t('Add an extra screen')}</strong>
            <span className="muted small">{t('A second monitor, a touch strip like the Xeneon Edge, a small screen: anything goes.')}</span>
          </button>
        ) : (
          <div className="scrs-grid">
            {displays.map((x, i) => (
              <DisplayCard key={x.id} t={t} c={c} n={i + 1} screen={x} screens={screens} monitors={list} onMonitors={reload} put={put} />
            ))}
          </div>
        )}

        <section className="scrs-card">
          <Switch
            on={s.menuClock !== false}
            onChange={(menuClock) => setS((o) => ({ ...o, menuClock }))}
            label={t('Clock while you are not in game')}
            hint={t(
              'In the main menu and while loading, screens show the time, the date and your group. The overlay shows a small card. Tap a screen to see its widgets.',
            )}
          />
        </section>

        <Phones t={t} onArrange={setPhone} />
        <ObsCard t={t} skin={overlay.scene.skin} />
      </div>
    </div>
  )
}
