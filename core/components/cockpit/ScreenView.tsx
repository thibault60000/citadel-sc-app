// The live screens and their previews share this drawing, always laid out at the screen's real size.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Placed, Rect } from '../../lib/board'
import { innerOf, makerAccentOf, marginOf, type Screen } from '../../lib/scene'
import { shipOf } from '../../lib/telemetry'
import { SceneCanvas } from './Scene'
import type { Size, View } from './scenes'
import type { WCtx } from './widgets'

interface Editing {
  grid: boolean
  view?: View
  sel: string | null
  onSel: (key: string | null) => void
  onChange: (items: Placed[]) => void
  onRemove: (key: string) => void
  incoming?: { rect: Rect; ok: boolean } | null
}

const noop = () => undefined

function groundOf(x: Screen): string {
  const { ground, color, color2 } = x.look
  if (ground === 'solid') return color
  if (ground === 'gradient') return `linear-gradient(160deg, ${color}, ${color2})`
  return 'transparent'
}

// Largest scale that fits x in the room.
export const fitIn = (x: Size, room: Size) => (x.w > 0 && x.h > 0 ? Math.min(room.w / x.w, room.h / x.h) : 1)

export function ScreenView({ screen, c, k = 1, edit = null }: { screen: Screen; c: WCtx; k?: number; edit?: Editing | null }) {
  const m = marginOf(screen)
  const room = innerOf(screen)
  const { look } = screen
  const ship = shipOf(c.v)
  const makerHex = look.makerAccent ? makerAccentOf(ship?.className, ship?.manufacturer) : null
  const qtState = ship?.quantum?.state
  const inQt = qtState === 'traveling' || qtState === 'spooling' || qtState === 'aligning'
  const at: CSSProperties = {
    width: screen.w,
    height: screen.h,
    transform: k === 1 ? undefined : `scale(${k})`,
    background: groundOf(screen),
    '--scr-op': look.opacity / 100,
    '--ts': (look.textScale ?? 100) / 100,
    '--ns': (look.numScale ?? 100) / 100,
    ...(makerHex ? { '--cyan': makerHex, '--blue': makerHex, '--mark': makerHex } : {}),
    // Keeps the handles the same size at any scale.
    '--k': k,
  }
  return (
    <div
      className={`scr scr--${screen.kind}${edit ? ' is-edit' : ''}${look.borderless ? ' scr--borderless' : ''}${look.hideTitles ? ' scr--notitles' : ''}${look.hideButtons ? ' scr--nobtns' : ''}${look.reduceFx ? ' scr--nofx' : ''}${inQt ? ` scr--qt scr--qt-${qtState}` : ''}`}
      style={{ width: screen.w * k, height: screen.h * k }}
    >
      <div className="scr-at" style={at}>
        {look.ground === 'none' && look.veil > 0 && (
          <div className="scr-veil" style={{ background: `color-mix(in srgb, ${look.color} ${look.veil}%, transparent)` }} />
        )}
        {edit && <div className="scr-margin" style={{ '--m': `${m}px` }} aria-hidden="true" />}
        <div className="scr-safe" style={{ left: m, top: m, width: room.w, height: room.h }}>
          <SceneCanvas
            c={c}
            scene={screen.scene}
            size={room}
            scale={k}
            edit={!!edit}
            grid={edit?.grid ?? false}
            view={edit?.view}
            sel={edit?.sel ?? null}
            onSel={edit?.onSel ?? noop}
            onChange={edit?.onChange ?? noop}
            onRemove={edit?.onRemove ?? noop}
            incoming={edit?.incoming ?? null}
          />
        </div>
      </div>
    </div>
  )
}

function useRoom<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [room, setRoom] = useState<Size>({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const on = () => setRoom({ w: node.clientWidth, h: node.clientHeight })
    on()
    const ro = new ResizeObserver(on)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])
  return [ref, room] as const
}

export function Thumb({ screen, c }: { screen: Screen; c: WCtx }) {
  const [ref, room] = useRoom<HTMLDivElement>()
  const k = room.w ? room.w / screen.w : 0
  return (
    <div ref={ref} className={`scr-thumb scr-thumb--${screen.kind}`} style={{ aspectRatio: `${screen.w} / ${screen.h}` }} aria-hidden="true" inert>
      {k > 0 && <ScreenView screen={screen} c={c} k={k} />}
    </div>
  )
}
