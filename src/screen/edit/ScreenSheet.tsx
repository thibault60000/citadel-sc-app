import { useRef, useState } from 'react'
import { defaultTabsFor, emptyScene, settle, templateFor, type Template } from '@core/components/cockpit/scenes'
import { ThemePick } from '@core/components/cockpit/ThemePick'
import { themeOf } from '@core/components/cockpit/themes'
import {
  DENSITIES,
  innerOf,
  LOOK_LIMITS,
  marginOf,
  rowsFor,
  regridScene,
  SCENE_LIMITS,
  withTabScene,
  type Density,
  type Scene,
  type Screen,
  type ScreenLook,
} from '@core/lib/scene'
import { Switch, type T } from '../../ui'
import { Choice, Color, Range } from './controls'

const BLACK = '#000000'

const DENSITY_LIST = Object.keys(DENSITIES) as Density[]
const DENSITY_NAME: Record<Density, string> = { large: 'Large', medium: 'Medium', fine: 'Fine' }

// Wider than this, only the strip layout fits.
const STRIP_RATIO = 2.6
const STRIP_TEMPLATES: [Template, string][] = [['hud', 'Starter layout']]
const TEMPLATES: [Template, string][] = [
  ['hud', 'Light frame'],
  ['cockpit', 'Full station'],
  ['panel', 'Dial panel'],
  ['controls', 'Control desk'],
  ['mfdQuad', 'Quad MFD Deck'],
  ['tactical', 'Tactical & map'],
  ['map', 'Full 3D map'],
  ['ground', 'Ground vehicle'],
  ['foot', 'On foot'],
  ['salvage', 'Salvage'],
  ['mining', 'Mining'],
  ['social', 'Social'],
  ['stats', 'Session stats'],
]
const TEXT_SCALES = [100, 115, 130, 150]
const NUM_SCALES = [75, 90, 100, 115, 130]
const percentItems = (scales: number[]) => scales.map((n): [string, string] => [String(n), `${n} %`])

export function ScreenSheet({
  t,
  screen,
  grid,
  onGrid,
  onChange,
}: {
  t: T
  screen: Screen
  grid: boolean
  onGrid: (on: boolean) => void
  // `undo` starts a new undo step.
  onChange: (next: Screen, undo?: boolean) => void
}) {
  const last = useRef(0)
  const [sure, setSure] = useState(false)
  const { look, scene } = screen
  const room = innerOf(screen)
  const step = () => {
    const now = Date.now()
    const fresh = now - last.current > 800
    last.current = now
    return fresh
  }
  const setLook = (p: Partial<ScreenLook>) => {
    const next = { ...screen, look: { ...look, ...p } }
    onChange(p.margin === undefined ? next : withTabScene(next, settle(next.scene, innerOf(next))), step())
  }
  const setScene = (next: Scene, undo = true) => onChange(withTabScene(screen, settle(next, room)), undo)
  // Over the game there is only a veil, so the theme's background does not apply.
  const dress = (skin: Scene['skin']) => {
    const [color, color2] = themeOf(skin).ground
    const next = withTabScene(screen, { ...scene, skin })
    onChange({ ...next, look: screen.kind === 'overlay' ? look : { ...look, ground: 'gradient', color, color2 } })
  }
  const startFrom = (layout: Scene) => setScene({ ...layout, skin: scene.skin })
  const resetTabs = () => {
    const tabs = defaultTabsFor(room, scene.cols).map((tab) => ({ ...tab, scene: { ...tab.scene, skin: scene.skin } }))
    onChange({ ...screen, tabs, activeTab: tabs[0].id, scene: tabs[0].scene })
  }
  const plain = look.color === BLACK ? 'black' : 'solid'
  const ground = look.ground === 'gradient' ? 'gradient' : plain
  const strip = room.w / Math.max(1, room.h) >= STRIP_RATIO
  const templates = strip ? STRIP_TEMPLATES : TEMPLATES
  const density = DENSITY_LIST.find((d) => DENSITIES[d] === scene.cols) ?? null
  const square = rowsFor(scene.cols, room.w, room.h)

  return (
    <div className="ed-sheet-body">
      <section className="ed-group">
        <h3 className="ed-label">{t('Theme')}</h3>
        <ThemePick t={t} value={scene.skin} onPick={dress} />
        <Switch
          on={!!look.borderless}
          onChange={(borderless) => setLook({ borderless })}
          label={t('Borderless widgets (floating HUD)')}
          hint={t('Removes the frame, background and corners of every widget on this screen.')}
        />
        <Switch
          on={!!look.hideTitles}
          onChange={(hideTitles) => setLook({ hideTitles })}
          label={t('Hide all titles')}
          hint={t('Hides the title bar of each widget for a cleaner HUD.')}
        />
        <Switch
          on={!!look.hideButtons}
          onChange={(hideButtons) => setLook({ hideButtons })}
          label={t('Hide buttons (read-only)')}
          hint={t('Hides the action bars, tabs and buttons inside widgets.')}
        />
        <Switch
          on={!!look.reduceFx}
          onChange={(reduceFx) => setLook({ reduceFx })}
          label={t('Reduce animations & effects')}
          hint={t('Turns off glows, pulses and sweeps: calmer and lighter.')}
        />
        <Switch
          on={!!look.makerAccent}
          onChange={(makerAccent) => setLook({ makerAccent })}
          label={t('Colour by ship maker')}
          hint={t('Tints the HUD after the maker of the ship you fly (Aegis, Anvil, Drake, RSI…).')}
        />
      </section>

      <section className="ed-group">
        <h3 className="ed-label">{t('Text and figure size')}</h3>
        <Choice label={t('Text')} value={String(look.textScale ?? 100)} items={percentItems(TEXT_SCALES)} onChange={(v) => setLook({ textScale: Number(v) })} />
        <Choice
          label={t('Large figures')}
          value={String(look.numScale ?? 100)}
          items={percentItems(NUM_SCALES)}
          onChange={(v) => setLook({ numScale: Number(v) })}
        />
      </section>

      <section className="ed-group">
        <h3 className="ed-label">{t('Background')}</h3>
        {screen.kind === 'overlay' ? (
          <>
            <p className="muted small">{t('The game stays visible: a veil darkens it under the widgets.')}</p>
            <Color t={t} label={t('Veil colour')} value={look.color} fallback="#000000" onChange={(v) => setLook({ color: v })} />
            <Range
              label={t('Veil')}
              value={look.veil}
              min={LOOK_LIMITS.veil[0]}
              max={LOOK_LIMITS.veil[1]}
              step={5}
              unit=" %"
              onChange={(n) => setLook({ veil: n })}
            />
          </>
        ) : (
          <>
            <Choice
              value={ground}
              items={[
                ['black', t('Black')],
                ['solid', t('Colour')],
                ['gradient', t('Gradient')],
              ]}
              onChange={(g) => setLook(g === 'black' ? { ground: 'solid', color: BLACK } : { ground: g })}
            />
            {(look.ground === 'gradient' || look.color !== BLACK) && (
              <Color t={t} label={t('Colour')} value={look.color} fallback="#05070a" onChange={(v) => setLook({ color: v })} />
            )}
            {look.ground === 'gradient' && (
              <Color t={t} label={t('Second colour')} value={look.color2} fallback="#0b1a26" onChange={(v) => setLook({ color2: v })} />
            )}
          </>
        )}
        <Range
          label={t('Widget opacity')}
          value={look.opacity}
          min={LOOK_LIMITS.opacity[0]}
          max={LOOK_LIMITS.opacity[1]}
          step={5}
          unit=" %"
          onChange={(n) => setLook({ opacity: n })}
        />
      </section>

      <section className="ed-group">
        <h3 className="ed-label">{t('Safety margin')}</h3>
        <Range
          label={marginOf(screen) === 0 ? t('0 px (edge to edge)') : t('{px} px all around', { px: marginOf(screen) })}
          value={look.margin}
          min={LOOK_LIMITS.margin[0]}
          max={LOOK_LIMITS.margin[1]}
          unit=" %"
          onChange={(n) => setLook({ margin: n })}
        />
        <div className="ed-row">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setLook({ margin: 0 })}>
            {t('Borderless full screen (0 px)')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setLook({ margin: 3 })}>
            {t('3% margin')}
          </button>
        </div>
        <p className="muted small">{t('At 0%, widgets can touch the edges of the screen.')}</p>
      </section>

      <section className="ed-group">
        <h3 className="ed-label">{t('Grid')}</h3>
        <Switch on={grid} onChange={onGrid} label={t('Show the grid')} />
        <Choice
          label={t('Fineness')}
          value={density}
          items={DENSITY_LIST.map((d) => [d, t(DENSITY_NAME[d])])}
          onChange={(d) => setScene(regridScene(scene, DENSITIES[d], rowsFor(DENSITIES[d], room.w, room.h)))}
        />
        <Range
          label={t('Columns')}
          value={scene.cols}
          min={SCENE_LIMITS.cols[0]}
          max={SCENE_LIMITS.cols[1]}
          onChange={(n) => setScene(regridScene(scene, n, rowsFor(n, room.w, room.h)), step())}
        />
        {square !== scene.rows && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setScene(regridScene(scene, scene.cols, square))}>
            {t('Square cells on my screen')}
          </button>
        )}
        <Range
          label={t('Spacing')}
          value={scene.gap}
          min={SCENE_LIMITS.gap[0]}
          max={SCENE_LIMITS.gap[1]}
          unit=" px"
          onChange={(n) => setScene({ ...scene, gap: n }, step())}
        />
      </section>

      <section className="ed-group">
        <h3 className="ed-label">{t('Start again from')}</h3>
        <div className="ed-row">
          {templates.map(([id, name]) => (
            <button key={id} type="button" className="btn btn--ghost btn--sm" onClick={() => startFrom(templateFor(id, room, scene.cols))}>
              {t(name)}
            </button>
          ))}
          {!strip && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={resetTabs}>
              {t('8 default tabs')}
            </button>
          )}
          {sure ? (
            <button
              type="button"
              className="btn btn--sm ed-danger"
              onClick={() => {
                startFrom(emptyScene(room, scene.cols))
                setSure(false)
              }}
            >
              {t('Remove everything?')}
            </button>
          ) : (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSure(true)} disabled={!scene.items.length}>
              {t('Empty screen')}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
