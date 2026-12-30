import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import { addTo, copyOf, extraOf, inView, sharing, withItem, type Size, type View } from '@core/components/cockpit/scenes'
import { fitIn, ScreenView } from '@core/components/cockpit/ScreenView'
import type { WCtx, WidgetId } from '@core/components/cockpit/widgets'
import type { Placed } from '@core/lib/board'
import { innerOf, marginOf, withTabScene, type Scene, type Screen } from '@core/lib/scene'
import { Saves } from '../../board/Saves'
import { Drawer } from './Drawer'
import { BAR, EditBar, useBarPosition, type Sheet } from './EditBar'
import { EditTabBar } from './EditTabBar'
import { useFloat } from './float'
import { clamp, GAP, useMeasured } from './geometry'
import { ItemCard } from './ItemCard'
import { Sampled } from './Sampled'
import { ScreenSheet } from './ScreenSheet'
import { useBring } from './useBring'
import { useHistory } from './useHistory'

const TAB_BAR_H = 38
const SHEET_TITLE: Record<Sheet, string> = { add: 'Add', screen: 'Theme', saves: 'Save / Load' }

// Widgets sharing a place cannot be told apart in the combined view.
const firstView = (scene: Scene): View => (scene.items.some((x) => sharing(scene.items, x).length > 0) ? 'ship' : 'all')

export function EditScreen({
  c,
  screen,
  room,
  onScreen,
  onDone,
  extra,
}: {
  c: WCtx
  screen: Screen
  // The window's size.
  room: Size
  onScreen: (s: Screen) => void
  onDone: () => void
  extra?: ReactNode
}) {
  const { t } = c
  const { scene } = screen
  const size = innerOf(screen)
  const k = fitIn(screen, room)
  const [sel, setSel] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [grid, setGrid] = useState(true)
  const [view, setView] = useState<View>(() => firstView(scene))
  const [full, setFull] = useState(false)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const barW = useMeasured(barRef, 'offsetWidth', BAR.w)
  const sheetH = useMeasured(sheetRef, 'offsetHeight', 400)
  const bar = useBarPosition(screen.id, room, barW)
  const history = useHistory(screen, onScreen)

  const setScene = (next: Scene, undo = true) => history.save(withTabScene(screen, next), undo)
  const setItems = (items: Placed[], undo = true) => setScene({ ...scene, items }, undo)
  const flashFull = () => {
    setFull(true)
    setTimeout(() => setFull(false), 1800)
  }
  const place = (it: Placed | null) => {
    if (!it) return flashFull()
    setItems([...scene.items, it])
    setSel(it.key)
  }
  const add = (id: WidgetId) => place(addTo(scene, id, size, extraOf(id, view)))
  const duplicate = (key: string) => {
    const it = scene.items.find((x) => x.key === key)
    if (it) place(copyOf(scene, it, size))
  }
  const remove = (key: string) => {
    setItems(scene.items.filter((x) => x.key !== key))
    if (sel === key) setSel(null)
  }
  const selected = sel ? (scene.items.find((x) => x.key === sel && inView(x, view)) ?? null) : null
  const setItem = (key: string, patch: Partial<Placed>, undo = true) => {
    const items = withItem(scene, key, patch, size)
    if (!items) return flashFull()
    setItems(items, undo)
    // Follow the widget to its new view.
    if (patch.when && patch.when !== 'always' && view !== 'all') setView(patch.when)
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps -- Any render can move the widget, and an unchanged rectangle sets nothing.
  useLayoutEffect(() => {
    const node = sel ? document.querySelector<HTMLElement>('.scr.is-edit .bd-item.is-on') : null
    const r = node?.getBoundingClientRect() ?? null
    setAnchor((a) => (r && a && r.x === a.x && r.y === a.y && r.width === a.width && r.height === a.height ? a : r))
  })

  // Escape deselects, then closes the panel, then leaves the editor (handled by ScreenWindow).
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (sel) setSel(null)
      else if (sheet) setSheet(null)
      else return
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onEsc, true)
    return () => window.removeEventListener('keydown', onEsc, true)
  }, [sel, sheet])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        history.undo()
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault()
        history.redo()
      } else if (key === 'd' && sel) {
        e.preventDefault()
        duplicate(sel)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const { grab, carried, incoming } = useBring({
    scene,
    size,
    canvas: '.scr.is-edit .scn',
    extra: (id) => extraOf(id, view),
    onTap: add,
    onDrop: (it) => {
      place(it)
      setSheet(null)
    },
  })
  const dragging = !!carried

  const toggleSheet = (next: Sheet) => {
    setSel(null)
    setSheet(sheet === next ? null : next)
  }
  // The panel opens below the bar, or above it when the bar is low on the screen.
  const low = bar.y + BAR.h / 2 > room.h / 2
  const sheetW = Math.min(sheet === 'add' ? 468 : 380, room.w - 2 * GAP)
  const aboveBar = bar.y - TAB_BAR_H - 8
  const sheetFloat = useFloat(
    `citadelle-edit-sheet:${screen.id}`,
    { x: clamp(bar.x, GAP, room.w - sheetW - GAP), y: low ? Math.max(GAP, aboveBar - sheetH) : bar.y + BAR.h + TAB_BAR_H + 8 },
    sheetW,
    room,
  )
  const sheetStyle = {
    left: sheetFloat.x,
    top: sheetFloat.y,
    width: sheetW,
    // A panel left at its default place must not run over the bar.
    maxHeight: !sheetFloat.pinned && low ? aboveBar - sheetFloat.y : sheetFloat.maxHeight,
  }

  const body = (cc: WCtx, sample: boolean) => (
    <div className={`scn-live scr-window ed${dragging ? ' is-bringing' : ''}${sample ? ' is-sample' : ''}`}>
      <ScreenView
        screen={screen}
        c={cc}
        k={k}
        edit={{
          grid,
          view,
          sel,
          onSel: (key) => {
            setSel(key)
            if (key) setSheet(null)
          },
          onChange: (items) => setItems(items),
          onRemove: remove,
          incoming,
        }}
      />
      {sample && (
        <span className="ed-sample" style={{ left: (room.w - screen.w * k) / 2 + marginOf(screen) * k, bottom: GAP }}>
          {t('Preview: sample figures until the game sends some')}
        </span>
      )}
      <EditBar t={t} ref={barRef} bar={bar} view={view} onView={setView} sheet={sheet} onSheet={toggleSheet} history={history} onDone={onDone} extra={extra} />
      <EditTabBar
        t={t}
        screen={screen}
        size={size}
        onScreen={(next) => {
          setSel(null)
          if (next.activeTab !== screen.activeTab) setView(firstView(next.scene))
          history.save(next)
        }}
        style={{ left: bar.x, top: low ? Math.max(GAP, bar.y - TAB_BAR_H - 4) : bar.y + BAR.h + 4, maxWidth: Math.max(320, room.w - bar.x - GAP) }}
      />
      {full && (
        <p className="ed-full" role="status" style={{ left: bar.x, top: low ? bar.y - 44 : bar.y + BAR.h + 8 }}>
          {t('No free room left: make the grid finer or remove a widget.')}
        </p>
      )}
      {sheet && (
        <aside ref={sheetRef} className={`ed-sheet${dragging ? ' is-away' : ''}`} style={sheetStyle} aria-label={t('Screen settings')}>
          <header className="ed-card-head ed-movable" {...sheetFloat.head} title={t('Drag to move')}>
            <Glyph name="g-grip" size={14} className="ed-head-grip" />
            <strong>{t(SHEET_TITLE[sheet])}</strong>
            {sheetFloat.pinned && (
              <button
                type="button"
                className="ed-tool ed-tool--sm"
                onClick={sheetFloat.reset}
                title={t('Put back under the bar')}
                aria-label={t('Put back under the bar')}
              >
                <Glyph name="g-pin" size={14} />
              </button>
            )}
            <button type="button" className="ed-tool ed-tool--sm" onClick={() => setSheet(null)} title={t('Close')} aria-label={t('Close')}>
              <Glyph name="g-close" size={14} />
            </button>
          </header>
          {sheet === 'add' && <Drawer t={t} c={cc} skin={scene.skin} view={view} onGrab={grab} onAdd={add} />}
          {sheet === 'screen' && <ScreenSheet t={t} screen={screen} grid={grid} onGrid={setGrid} onChange={history.save} />}
          {sheet === 'saves' && (
            <div className="ed-sheet-body">
              <Saves t={t} scene={scene} size={size} onLoad={(saved) => setScene(saved)} />
            </div>
          )}
        </aside>
      )}
      {selected && anchor && !dragging && (
        <ItemCard
          t={t}
          it={selected}
          anchor={anchor}
          room={room}
          bar={{ x: bar.x, y: bar.y, w: barW, h: BAR.h }}
          store={`citadelle-edit-card:${screen.id}`}
          onSet={(patch, undo) => setItem(selected.key, patch, undo)}
          onRemove={() => remove(selected.key)}
          onDuplicate={() => duplicate(selected.key)}
          onClose={() => setSel(null)}
        />
      )}
      {carried}
    </div>
  )

  const streaming = c.tel?.report?.phase === 'streaming'
  return streaming ? body(c, false) : <Sampled c={c}>{(cc) => body(cc, true)}</Sampled>
}
