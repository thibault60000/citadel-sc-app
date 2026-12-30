import type { CSSProperties } from 'react'
import { GLYPHS, type GlyphName } from '../../lib/glyphs'

export type { GlyphName }

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"'

const SPRITE = Object.entries(GLYPHS)
  .map(([id, d]) => `<symbol id="${id}" ${S}><path d="${d}"/></symbol>`)
  .join('')

export function GlyphSprite() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPRITE }} />
}

export function Glyph({ name, size = 16, className, style }: { name: GlyphName; size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} className={className} style={style} aria-hidden="true" focusable="false">
      <use href={`#${name}`} />
    </svg>
  )
}
