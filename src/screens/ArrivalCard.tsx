import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { emit } from '@tauri-apps/api/event'
import { ArrivalTitle, type ArrivalShow } from '@core/components/cockpit/Arrival'
import { Glyph } from '@core/components/cockpit/glyphs'
import { THEMES, themeOf } from '@core/components/cockpit/themes'
import {
  ARRIVAL_AT,
  ARRIVAL_COLORS,
  ARRIVAL_DEFAULTS,
  ARRIVAL_RANGE,
  arrivalCard,
  arrivalPrefs,
  type ArrivalAt,
  type ArrivalColor,
  type ArrivalPrefs,
} from '@core/lib/arrival'
import type { Skin } from '@core/lib/board'
import type { DesktopBundle } from '@core/lib/pack'
import { Choice, Range } from '../screen/edit/controls'
import { ARRIVAL_TRY, sampleArrival } from '../screen/useArrival'
import { useSettings } from '../store'
import { Switch, type T } from '../ui'

const COLOR_NAME: Record<ArrivalColor, string> = { theme: 'The theme’s own', white: 'White', cyan: 'Cyan', amber: 'Amber', green: 'Green', violet: 'Violet' }
const AT_NAME: Record<ArrivalAt, string> = { top: 'Top', middle: 'Centre', bottom: 'Bottom' }

export function ArrivalCard({ t, bundle, overlay, skin }: { t: T; bundle: DesktopBundle | null; overlay: boolean; skin: Skin }) {
  const [s, setS] = useSettings()
  const prefs = useMemo(() => arrivalPrefs(s.arrival), [s.arrival])
  const set = (p: Partial<ArrivalPrefs>) => setS((o) => ({ ...o, arrival: { ...arrivalPrefs(o.arrival), ...p } }))
  const pct = (n: number) => Math.round(n * 100)
  const changed = JSON.stringify({ ...prefs, on: true }) !== JSON.stringify(ARRIVAL_DEFAULTS)
  return (
    <section className={`scrs-card${prefs.on ? '' : ' is-off'}`}>
      <div className="scrs-card-head">
        <Switch
          on={prefs.on}
          onChange={(on) => set({ on })}
          label={t('Arrival title')}
          hint={t('The name of the place you reach, large over the game, with the services it offers. Planets, moons, stations, cities and outposts.')}
        />
        {prefs.on && (
          <button className="btn btn--sm" disabled={!overlay} onClick={() => void emit(ARRIVAL_TRY)}>
            <Glyph name="g-play" size={14} /> {t('Show it on screen')}
          </button>
        )}
      </div>
      {prefs.on && !overlay && <p className="muted small">{t('Turn on the overlay above: it is what shows the title over the game.')}</p>}
      {prefs.on && (
        <div className="arr">
          <Preview t={t} prefs={prefs} bundle={bundle} skin={skin} />
          <div className="arr-set">
            <label className="ed-field">
              <span className="ed-label">{t('Theme')}</span>
              <select value={prefs.theme} onChange={(e) => set({ theme: e.target.value as ArrivalPrefs['theme'] })}>
                <option value="screen">{t('Same as the overlay ({name})', { name: t(themeOf(skin).name) })}</option>
                {THEMES.map((x) => (
                  <option key={x.id} value={x.id}>
                    {t(x.name)}
                  </option>
                ))}
              </select>
            </label>
            <Choice
              label={t('Title entrance')}
              value={prefs.entry}
              items={[
                ['approach', t('Approach')],
                ['cut', t('Instant')],
              ]}
              onChange={(entry) => set({ entry })}
            />
            <Choice label={t('Position on screen')} value={prefs.at} items={ARRIVAL_AT.map((k) => [k, t(AT_NAME[k])])} onChange={(at) => set({ at })} />
            <Choice
              label={t('Colour')}
              value={prefs.color}
              items={ARRIVAL_COLORS.map((k) => [
                k,
                <span key={k} className={`arr-ink arr-ink--${k}`} role="img" aria-label={t(COLOR_NAME[k])} title={t(COLOR_NAME[k])} />,
              ])}
              onChange={(color) => set({ color })}
            />
            <Range
              label={t('Size')}
              value={pct(prefs.size)}
              min={pct(ARRIVAL_RANGE.size[0])}
              max={pct(ARRIVAL_RANGE.size[1])}
              step={5}
              unit=" %"
              onChange={(n) => set({ size: n / 100 })}
            />
            <Range
              label={t('Time on screen')}
              value={prefs.hold}
              min={ARRIVAL_RANGE.hold[0]}
              max={ARRIVAL_RANGE.hold[1]}
              step={0.5}
              unit=" s"
              onChange={(hold) => set({ hold })}
            />
            <Switch on={prefs.names} onChange={(names) => set({ names })} label={t('Service names')} hint={t('Under each icon.')} />
            {changed && (
              <button className="btn btn--ghost btn--sm" onClick={() => set({ ...ARRIVAL_DEFAULTS })}>
                <Glyph name="g-reset" size={14} /> {t('Default settings')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

// The title stays on screen here. Changing its entrance plays it again.
function Preview({ t, prefs, bundle, skin }: { t: T; prefs: ArrivalPrefs; bundle: DesktopBundle | null; skin: Skin }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const node = box.current
    if (!node) return
    const ro = new ResizeObserver(() => setW(node.clientWidth))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])
  const card = useMemo(() => arrivalCard(sampleArrival(bundle?.places)), [bundle])
  const [show, setShow] = useState<ArrivalShow>({ id: 0, card, approach: null, landed: true })
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const grow = prefs.entry === 'approach'
    setShow((x) => ({ ...x, id: x.id + 1, approach: grow ? 800 : null, landed: !grow }))
    if (!grow) return
    const land = setTimeout(() => setShow((x) => ({ ...x, landed: true })), 800)
    return () => clearTimeout(land)
  }, [prefs.entry])
  // Drawn for a 1280 × 720 screen, then scaled down.
  const k = w / 1280
  return (
    <div ref={box} className="scr-thumb scr-thumb--overlay arr-view" aria-hidden="true">
      {w > 0 && (
        <div className="arr-screen" style={{ transform: `scale(${k})` }}>
          <ArrivalTitle
            key={show.id}
            show={{ ...show, card }}
            prefs={{ ...prefs, hold: 86_400 }}
            skin={skin}
            room={{ w: 1280, h: 720 }}
            t={t}
            onDone={() => undefined}
          />
        </div>
      )}
    </div>
  )
}
