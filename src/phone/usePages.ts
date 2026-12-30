// Only the current orientation is edited. The other one follows it until it is arranged too.
import { useMemo, useState } from 'react'
import { pageScene } from '@core/components/cockpit/phone-pages'
import { addTo, copyOf, extraOf, inView, shortId, withItem, type Size, type View } from '@core/components/cockpit/scenes'
import type { WidgetId } from '@core/components/cockpit/widgets'
import type { Placed } from '@core/lib/board'
import { movePage, turnOf, type PhoneLayout, type PhonePage } from '@core/lib/phone'

export function usePages({
  layout,
  at,
  room,
  onLayout,
  onAt,
  onFull,
}: {
  layout: PhoneLayout
  at: number
  room: Size
  onLayout: (l: PhoneLayout) => void
  onAt: (i: number) => void
  onFull: () => void
}) {
  const cur = Math.min(at, layout.pages.length - 1)
  const page = layout.pages[cur]
  const scene = useMemo(() => pageScene(page, room, layout.skin), [page, room, layout.skin])
  const [view, setView] = useState<View>('all')
  const [sel, setSel] = useState<string | null>(null)
  const [past, setPast] = useState<PhoneLayout[]>([])
  const picked = scene.items.find((x) => x.key === sel && inView(x, view)) ?? null

  const save = (next: PhoneLayout, undo = true) => {
    if (undo) setPast((p) => [...p.slice(-39), layout])
    onLayout(next)
  }
  const setPage = (p: PhonePage, undo = true) => save({ ...layout, pages: layout.pages.map((x) => (x.id === page.id ? p : x)) }, undo)
  const setItems = (items: Placed[], undo = true) => setPage({ ...page, [turnOf(room)]: { ...scene, items } }, undo)
  // On a phone, widgets show in every view unless they were added to a specific one.
  const extra = (id: WidgetId): Partial<Placed> => ({ when: 'always', ...extraOf(id, view) })
  const place = (it: Placed | null) => {
    if (!it) return onFull()
    setItems([...scene.items, it])
    setSel(it.key)
  }

  return {
    cur,
    page,
    scene,
    view,
    setView,
    sel,
    setSel,
    picked,
    extra,
    save,
    setPage,
    setItems,
    place,
    add: (id: WidgetId) => place(addTo(scene, id, room, extra(id))),
    copy: () => picked && place(copyOf(scene, picked, room)),
    setPicked: (p: Partial<Placed>, undo?: boolean) => {
      const items = picked && withItem(scene, picked.key, p, room)
      if (!items) return onFull()
      setItems(items, undo)
      // Follow the widget to its new view.
      if (p.when && p.when !== 'always' && view !== 'all') setView(p.when)
    },
    remove: (key: string) => {
      setItems(scene.items.filter((x) => x.key !== key))
      setSel(null)
    },
    drop: () => {
      save({ ...layout, pages: layout.pages.filter((x) => x.id !== page.id) })
      onAt(Math.max(0, cur - 1))
      setSel(null)
    },
    shift: (by: -1 | 1) => {
      save({ ...layout, pages: movePage(layout.pages, page.id, by) })
      onAt(cur + by)
    },
    fresh: () => {
      save({ ...layout, pages: [...layout.pages, { id: shortId(), kind: 'blank' }] })
      onAt(layout.pages.length)
      setSel(null)
    },
    canUndo: past.length > 0,
    undo: () => {
      const last = past[past.length - 1]
      if (!last) return
      setPast(past.slice(0, -1))
      setSel(null)
      onAt(Math.min(cur, last.pages.length - 1))
      onLayout(last)
    },
  }
}

export type Pages = ReturnType<typeof usePages>
