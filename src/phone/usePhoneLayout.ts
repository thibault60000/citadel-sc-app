import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Size } from '@core/components/cockpit/scenes'
import { knownOrOld } from '@core/components/cockpit/widgets'
import { cleanLayout, type PhoneLayout } from '@core/lib/phone'
import { saveLayout } from './link'

// CSS pixels around the widgets.
export const PAD = 6

// Saved to the PC shortly after each change, and sent again once it is back in reach. Pages arranged on the PC show up
// here unless a local change is still unsent.
export function usePhoneLayout(kept: unknown, on: boolean) {
  const [layout, setLayout] = useState<PhoneLayout>(() => cleanLayout(kept, knownOrOld))
  const unsaved = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const send = (l: PhoneLayout) => void saveLayout(l).then((ok) => ok && (unsaved.current = false))
  const put = (l: PhoneLayout) => {
    setLayout(l)
    unsaved.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(() => send(l), 400)
  }
  useEffect(() => {
    if (!unsaved.current) setLayout(cleanLayout(kept, knownOrOld))
  }, [kept])
  useEffect(() => {
    if (on && unsaved.current) send(layout)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Only when the link comes back.
  }, [on])
  return [layout, put] as const
}

// The room left for the widgets above the tabs.
export function useStage() {
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<Size>({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const read = () => setRoom({ w: node.clientWidth - 2 * PAD, h: node.clientHeight - 2 * PAD })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])
  return [ref, room] as const
}
