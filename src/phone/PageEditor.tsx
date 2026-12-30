import { useRef, useState } from 'react'
import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import { PAGE_GLYPH, PAGE_NAME } from '@core/components/cockpit/phone-pages'
import { SceneCanvas } from '@core/components/cockpit/Scene'
import { VIEWS, type Size } from '@core/components/cockpit/scenes'
import { widget, type WCtx, type WidgetId } from '@core/components/cockpit/widgets'
import type { PhoneLayout } from '@core/lib/phone'
import { Drawer } from '../screen/edit/Drawer'
import { ItemOptions } from '../screen/edit/ItemOptions'
import { Sampled } from '../screen/edit/Sampled'
import { VIEW_GLYPH, VIEW_NAME } from '../screen/edit/ViewPick'
import type { T } from '../ui'
import { PageForm } from './PageForm'
import { Sheet } from './Sheet'
import { usePages } from './usePages'

type Panel = 'add' | 'page' | 'item'

export function PageEditor({
  t,
  c,
  layout,
  at,
  room,
  pad,
  adding,
  onLayout,
  onAt,
  onDone,
}: {
  t: T
  c: WCtx
  layout: PhoneLayout
  at: number
  room: Size
  pad: number
  // Opens on the widget list, for a page just created.
  adding: boolean
  onLayout: (l: PhoneLayout) => void
  onAt: (i: number) => void
  onDone: () => void
}) {
  const [panel, setPanel] = useState<Panel | null>(adding ? 'add' : null)
  const [full, setFull] = useState(false)
  const flash = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const p = usePages({
    layout,
    at,
    room,
    onLayout,
    onAt,
    onFull: () => {
      clearTimeout(flash.current)
      setFull(true)
      flash.current = setTimeout(() => setFull(false), 2200)
    },
  })
  const { page, scene, picked, view } = p

  const tool = (glyph: GlyphName, name: string, on: () => void, disabled = false) => (
    <button type="button" onClick={on} disabled={disabled}>
      <Glyph name={glyph} size={20} />
      <span>{t(name)}</span>
    </button>
  )

  const body = (cc: WCtx) => (
    <>
      <div className="ph-edit" style={{ padding: pad }}>
        <SceneCanvas
          c={cc}
          scene={scene}
          size={room}
          edit
          grid
          view={view}
          sel={p.sel}
          onSel={p.setSel}
          onChange={(items) => p.setItems(items)}
          onRemove={p.remove}
        />
        {full && (
          <p className="ph-state is-lost" role="status">
            {t('No room left: shrink or remove a widget, or add a page.')}
          </p>
        )}
      </div>
      <nav className="ph-tabs ph-tabs--edit" aria-label={t('Edit this page')}>
        <div className="ph-tabs-list">
          {picked ? (
            <>
              {tool('g-mode', 'Adjust', () => setPanel('item'))}
              {tool('g-copy', 'Duplicate', p.copy)}
              {tool('g-trash', 'Remove', () => p.remove(picked.key))}
            </>
          ) : (
            <>
              {tool('g-plus', 'Add', () => setPanel('add'))}

              {tool(VIEW_GLYPH[view], VIEW_NAME[view], () => p.setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]))}
              {tool(PAGE_GLYPH[page.kind], 'Page', () => setPanel('page'))}
              {tool('g-undo', 'Cancel', p.undo, !p.canUndo)}
            </>
          )}
        </div>
        <button type="button" className="ph-more ph-done" onClick={picked ? () => p.setSel(null) : onDone}>
          <Glyph name="g-check" size={20} />
          <span>{picked ? t('OK') : t('Done')}</span>
        </button>
      </nav>
      {panel === 'add' && (
        <Sheet t={t} title={t('Add')} glyph="g-plus" onClose={() => setPanel(null)}>
          <Drawer
            t={t}
            c={cc}
            skin={scene.skin}
            view={view}
            onAdd={(id) => {
              setPanel(null)
              p.add(id)
            }}
          />
        </Sheet>
      )}
      {panel === 'item' && picked && (
        <Sheet t={t} title={t(widget(picked.id as WidgetId).name)} glyph={widget(picked.id as WidgetId).glyph} onClose={() => setPanel(null)}>
          <ItemOptions t={t} it={picked} onSet={p.setPicked} />
        </Sheet>
      )}
      {panel === 'page' && (
        <Sheet t={t} title={page.name ?? t(PAGE_NAME[page.kind])} glyph={PAGE_GLYPH[page.kind]} onClose={() => setPanel(null)}>
          <PageForm t={t} layout={layout} p={p} onDone={(what) => setPanel(what === 'fresh' ? 'add' : null)} />
        </Sheet>
      )}
    </>
  )

  return c.tel?.report?.phase === 'streaming' ? body(c) : <Sampled c={c}>{body}</Sampled>
}
