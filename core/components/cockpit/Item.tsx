import type { CSSProperties, KeyboardEvent as RKey, PointerEvent as RPointer, ReactNode } from 'react'
import type { Accent, Look, Placed } from '../../lib/board'
import { Glyph } from './glyphs'
import { HEAD, isWidget, shownNow, tintOf, whenOf, widget, WidgetBody, type WCtx } from './widgets'

const ACCENT_VAR: Record<Exclude<Accent, 'auto'>, string> = {
  cyan: 'var(--blue)',
  amber: '#f2c230',
  green: 'var(--green)',
  red: 'var(--red)',
  violet: 'var(--violet)',
  ink: 'var(--ink)',
}
const FAMILY_VAR = { flight: 'var(--blue)', ship: 'var(--blue)', ground: 'var(--amber)', person: 'var(--green)', session: 'var(--ink-3)' }

const accentOf = (look: Look) => look.color ?? (look.accent && look.accent !== 'auto' ? ACCENT_VAR[look.accent] : null)

export function Item({
  it,
  c,
  edit,
  on,
  dragged,
  style,
  handles,
  className = '',
  hidden = false,
  onDown,
  onKey,
}: {
  it: Placed
  c: WCtx
  edit: boolean
  on: boolean
  dragged: boolean
  style: CSSProperties
  handles: readonly string[]
  className?: string
  hidden?: boolean
  onDown: (e: RPointer, mode: string) => void
  onKey: (e: RKey) => void
}) {
  const { t } = c
  if (!isWidget(it.id)) return null
  const w = widget(it.id)
  const look: Look = it.look ?? {}
  const acc = accentOf(look)
  // The heading only shows if the widget keeps its smallest size under it.
  const bw = Number(style.width) || 0
  const bh = Number(style.height) || 0
  const title = (look.title ?? true) && bh - HEAD >= w.min[1] && bw >= 72
  const css: CSSProperties = {
    ...style,
    '--mark': acc ?? FAMILY_VAR[w.family],
    '--fillo': `calc(${(look.fill ?? 100) / 100} * var(--scr-op, 1))`,
    ...(acc ? { '--blue': acc, '--green': acc, '--acc': acc } : {}),
    ...(look.bg ? { '--bgc': look.bg } : {}),
    ...(look.ink ? { '--ink': look.ink, '--ink-2': look.ink, '--ink-3': `color-mix(in srgb, ${look.ink} 70%, transparent)` } : {}),
  }
  const when = whenOf(it)
  const away = !edit && (hidden || !shownNow(when, c.v))
  // The game is waiting for its passphrase.
  const locked = !edit && c.tel?.report?.phase === 'locked'
  const body: ReactNode = locked ? (
    <span className="bd-locked">
      <Glyph name="g-lock" size={28} />
    </span>
  ) : (
    <WidgetBody it={it} c={c} />
  )
  const cls = [
    'bd-item',
    `bd-item--${it.id}`,
    `tint-${tintOf(w.id)}`,
    look.frame === false && 'is-frameless',
    look.title === false && 'is-notitle',
    look.buttons === false && 'is-nobtns',
    look.compact === true && 'is-compact',
    look.fx === false && 'is-nofx',
    on && 'is-on',
    dragged && 'is-dragged',
    acc && 'is-accent',
    away && 'is-away',
    look.bg && 'has-bg',
    look.ink && 'has-ink',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <section
      className={cls}
      aria-hidden={away || undefined}
      style={css}
      tabIndex={edit ? 0 : undefined}
      aria-label={edit ? `${look.label || t(w.name)} · ${t('arrows: move, Shift + arrows: resize, Delete: remove')}` : undefined}
      onPointerDown={(e) => onDown(e, 'move')}
      onKeyDown={onKey}
    >
      {title && (
        <header className="bd-item-head">
          <Glyph name={w.glyph} size={14} />
          <h3>{look.label || t(w.short)}</h3>
        </header>
      )}
      <div className="bd-item-body">{body}</div>
      {edit && (
        <>
          {handles.map((h) => (
            <span key={h} className={`bd-h bd-h--${h}`} onPointerDown={(e) => onDown(e, h)} aria-hidden="true" />
          ))}
          <span className="bd-size" aria-hidden="true">
            {it.w} × {it.h}
          </span>
          {when !== 'always' && (
            <span
              className={`bd-when bd-when--${when}`}
              title={when === 'ship' ? t('Only in a ship') : when === 'ground' ? t('In ground vehicle only') : t('Only on foot')}
            >
              <Glyph name={when === 'ship' ? 'g-hull' : when === 'ground' ? 'g-ground' : 'g-person'} size={12} />
            </span>
          )}
        </>
      )}
    </section>
  )
}
