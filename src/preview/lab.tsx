// Every widget at every size it must hold, checked by npm run check:widgets.
// ?window=lab&lang=…&data=live|max|none&skin=glass|hud
// With data=max: &health=0.2 sets the character's health, &wounds=head:1,leftArm:3 their injuries.
import { createRoot } from 'react-dom/client'
import { GlyphSprite } from '@core/components/cockpit/glyphs'
import { Item } from '@core/components/cockpit/Item'
import { WIDGETS, type WCtx, type WidgetId } from '@core/components/cockpit/widgets'
import { translate } from '@core/i18n'
import { isLang, LANG_INFO } from '@core/i18n/languages'
import type { Placed } from '@core/lib/board'
import { DEMO_NAMES } from '@core/lib/gear'
import { demoParty } from '@core/lib/party'
import { demoSession } from '@core/lib/session'
import { useHost } from '../host'
import { fmt } from '../instruments'
import { hydrate, readSettings } from '../store'
import { useShipKeys, useTelemetry, type Telemetry } from '../telemetry'
import { EXTRA_ACTIONS, labSite, LONG, maxParty, maxSession, maxView, NONE } from './lab-data'
import '../fonts.css'
import '../styles/index.css'

const q = new URLSearchParams(location.search)
const data = q.get('data') ?? 'live'
const skin = q.get('skin') ?? 'glass'
const only = q.get('only')?.split(',')

function sizes(min: [number, number], start: [number, number]): [string, number, number][] {
  const h = Math.max(min[1], 120)
  return [
    ['min', min[0], min[1]],
    ['min+1', min[0] + 40, min[1] + 40],
    ['start', start[0], start[1]],
    ['large', Math.round(start[0] * 2), Math.round(start[1] * 1.8)],
    ['strip', Math.max(min[0], Math.round((h * 32) / 9)), h],
  ]
}

const MAX = maxView(Number(q.get('health') ?? 0.04))
const DEMO_SESSION = demoSession(Date.now())
const MAX_SESSION = maxSession(Date.now())
const MAX_PARTY = maxParty(skin === 'hud', q.get('wounds'))

function caseData({ view, catalog }: Telemetry): Pick<WCtx, 'v' | 'party' | 'session'> & Pick<Telemetry, 'catalog'> {
  if (data === 'none') return { v: NONE, party: null, session: null, catalog: null }
  if (data === 'max')
    return { v: MAX, party: MAX_PARTY, session: MAX_SESSION, catalog: catalog && { ...catalog, actions: [...catalog.actions, ...EXTRA_ACTIONS] } }
  return { v: view, party: demoParty(Date.now()), session: DEMO_SESSION, catalog }
}

function Lab() {
  const s = readSettings()
  const live = useTelemetry({ enabled: true, commands: true, sensitive: false, passive: true })
  const { v, party, session, catalog } = caseData(live)
  const tel: Telemetry = { ...live, view: v, catalog }
  const keys = useShipKeys(tel, true, false)
  const t: WCtx['t'] = (x, p) => translate(s.lang, x, p)
  const host = useHost()
  const c: WCtx = {
    t,
    f: fmt(s.lang),
    loc: LANG_INFO[s.lang].intl,
    v,
    bundle: {
      gear: data === 'max' ? { volt_rifle_energy_01: LONG } : DEMO_NAMES,
      ...labSite(v.player?.contract?.title ?? '', data === 'max', v.ship?.className ?? undefined),
    },
    keys,
    commands: true,
    tel: data === 'none' ? undefined : tel,
    party,
    session,
    host,
  }
  const noop = () => {}
  return (
    <div className={`lab scn bd-grid bd-grid--${skin}`} data-ready={live.view.ship || data !== 'live' ? '' : undefined}>
      {WIDGETS.filter((w) => !only || only.includes(w.id)).map((w) =>
        sizes(w.min, w.start).map(([name, bw, bh]) => {
          const it: Placed = {
            key: `${w.id}-${name}`,
            id: w.id as WidgetId,
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            ...(w.id === 'value' ? { gauge: { metric: 'speed', as: 'spark' } } : {}),
          }
          return (
            <figure key={it.key} className="lab-case" data-case={`${w.id} ${name} ${bw}×${bh}`} style={{ width: bw, height: bh }}>
              <Item
                it={it}
                c={c}
                edit={false}
                on={false}
                dragged={false}
                style={{ width: bw, height: bh, transform: 'none', animation: 'none' }}
                handles={[]}
                onDown={noop}
                onKey={noop}
              />
            </figure>
          )
        }),
      )}
    </div>
  )
}

const lang = q.get('lang')
await hydrate()
if (lang && isLang(lang)) document.documentElement.lang = lang
document.body.classList.add('is-lab')
createRoot(document.getElementById('root')!).render(
  <>
    <GlyphSprite />
    <style>{`.lab{display:flex;flex-wrap:wrap;gap:16px;padding:16px;align-items:flex-start;background:#0b0c0e}.lab-case{position:relative;margin:0;flex:none}.lab-case .bd-item{animation:none}.lab-case .bd-item::after{display:none}`}</style>
    <Lab />
  </>,
)
