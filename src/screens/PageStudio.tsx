import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Glyph } from '@core/components/cockpit/glyphs'
import { PAGE_GLYPH, PAGE_NAME } from '@core/components/cockpit/phone-pages'
import { SceneCanvas } from '@core/components/cockpit/Scene'
import type { Size } from '@core/components/cockpit/scenes'
import { knownOrOld, type WCtx } from '@core/components/cockpit/widgets'
import { cleanLayout, MAX_PAGES, sideRoom, type PhoneLayout, type Turn } from '@core/lib/phone'
import { PageForm } from '../phone/PageForm'
import { usePages } from '../phone/usePages'
import type { Device, DevicePages } from '../phones'
import { Choice } from '../screen/edit/controls'
import { Drawer } from '../screen/edit/Drawer'
import { Sampled } from '../screen/edit/Sampled'
import { useBring } from '../screen/edit/useBring'
import { ViewPick } from '../screen/edit/ViewPick'
import type { T } from '../ui'
import { PickedWidget } from './PickedWidget'
import { StudioHeader } from './StudioHeader'

function useFit(frame: Size) {
  const ref = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(0)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const read = () => setK(Math.min(1, node.clientWidth / frame.w, node.clientHeight / frame.h))
    read()
    const ro = new ResizeObserver(read)
    ro.observe(node)
    return () => ro.disconnect()
  }, [frame.w, frame.h])
  return [ref, k] as const
}

// Border of the drawn phone around its page.
const EDGE = 16

export function PageStudio({
  t,
  c,
  device,
  others,
  kept,
  layout,
  onLayout,
  onClose,
}: {
  t: T
  c: WCtx
  device: Device
  others: Device[]
  kept: DevicePages
  layout: PhoneLayout
  onLayout: (l: PhoneLayout) => void
  onClose: () => void
}) {
  const [turn, setTurn] = useState<Turn>(kept.wide && !kept.tall ? 'wide' : 'tall')
  const [at, setAt] = useState(0)
  const [side, setSide] = useState<'add' | 'page'>('add')
  const [full, setFull] = useState(false)
  const flash = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const { w, h } = kept[turn] ?? sideRoom(kept[turn === 'tall' ? 'wide' : 'tall'], turn)
  const room = useMemo(() => ({ w, h }), [w, h])
  const frame = { w: w + 2 * EDGE, h: h + 2 * EDGE }
  const [box, k] = useFit(frame)

  const p = usePages({
    layout,
    at,
    room,
    onLayout,
    onAt: setAt,
    onFull: () => {
      clearTimeout(flash.current)
      setFull(true)
      flash.current = setTimeout(() => setFull(false), 2600)
    },
  })
  const { scene, picked, view } = p
  const { grab, carried, incoming } = useBring({ scene, size: room, canvas: '.phe-frame .scn', extra: p.extra, onTap: p.add, onDrop: p.place })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') return picked ? p.setSel(null) : onClose()
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      if (key === 'z') {
        e.preventDefault()
        p.undo()
      } else if (key === 'd' && picked) {
        e.preventDefault()
        p.copy()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const copyFrom = (id: string) =>
    void invoke<DevicePages | null>('phone_pages', { id })
      .then((pages) => {
        if (!pages) return
        p.save(cleanLayout(pages.layout, knownOrOld))
        p.setSel(null)
        setAt(0)
      })
      .catch(() => {})

  const note = (sample: boolean) => {
    if (full) return t('No room left: shrink or remove a widget, or add a page.')
    if (!kept[turn]) return t('Estimated size: open the page once this way round on the device to get it to the pixel.')
    return sample ? t('Preview: sample figures until the game sends some') : ''
  }

  const body = (cc: WCtx, sample: boolean) => (
    <div className="phe">
      <StudioHeader t={t} device={device} others={others} canUndo={p.canUndo} onUndo={p.undo} onCopy={copyFrom} onClose={onClose} />

      <div className="phe-bar">
        <div className="phe-pages" role="group" aria-label={t('Pages')}>
          {layout.pages.map((x, i) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={i === p.cur}
              onClick={() => {
                setAt(i)
                p.setSel(null)
              }}
            >
              <Glyph name={PAGE_GLYPH[x.kind]} size={16} />
              <span>{x.name ?? t(PAGE_NAME[x.kind])}</span>
            </button>
          ))}
          <button
            type="button"
            disabled={layout.pages.length >= MAX_PAGES}
            onClick={() => {
              p.fresh()
              setSide('add')
            }}
            aria-label={t('New page')}
            title={t('New page')}
          >
            <Glyph name="g-plus" size={16} />
          </button>
        </div>
        <div className="grow" />
        <ViewPick t={t} view={view} onView={p.setView} />
        <Choice
          value={turn}
          items={[
            ['tall', t('Portrait')],
            ['wide', t('Landscape')],
          ]}
          onChange={(next) => {
            setTurn(next)
            p.setSel(null)
          }}
        />
      </div>

      <div className="phe-main">
        <div ref={box} className="phe-stage" onPointerDown={(e) => e.target === e.currentTarget && p.setSel(null)}>
          {k > 0 && (
            <div className="phe-frame" style={{ width: frame.w * k, height: frame.h * k }}>
              <div style={{ padding: EDGE, transform: `scale(${k})`, transformOrigin: '0 0', width: frame.w, height: frame.h }}>
                <SceneCanvas
                  c={cc}
                  scene={scene}
                  size={room}
                  scale={k}
                  edit
                  grid
                  view={view}
                  sel={p.sel}
                  onSel={p.setSel}
                  onChange={(items) => p.setItems(items)}
                  onRemove={p.remove}
                  incoming={incoming}
                />
              </div>
            </div>
          )}
          <p className={`phe-note${full ? ' is-full' : ''}`} role="status">
            {note(sample)}
          </p>
        </div>

        <aside className="phe-side">
          {picked ? (
            <PickedWidget t={t} it={picked} onSet={p.setPicked} onCopy={p.copy} onRemove={() => p.remove(picked.key)} onClose={() => p.setSel(null)} />
          ) : (
            <>
              <Choice
                value={side}
                items={[
                  ['add', t('Widgets')],
                  ['page', t('Page')],
                ]}
                onChange={setSide}
              />
              {side === 'add' ? (
                <Drawer t={t} c={cc} skin={scene.skin} view={view} onGrab={grab} onAdd={p.add} />
              ) : (
                <div className="ed-sheet-body">
                  <PageForm t={t} layout={layout} p={p} onDone={(what) => what === 'fresh' && setSide('add')} />
                </div>
              )}
            </>
          )}
        </aside>
      </div>
      {carried}
    </div>
  )

  return c.tel?.report?.phase === 'streaming' ? body(c, false) : <Sampled c={c}>{(cc) => body(cc, true)}</Sampled>
}
