import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Skin } from '../../lib/board'
import type { ArrivalCard, ArrivalPrefs } from '../../lib/arrival'
import { PLACE_KIND, SERVICE_ICON, SERVICE_SIGN } from '../../lib/places'
import type { T } from './format'
import type { Size } from './scenes'

export interface ArrivalShow {
  id: number
  card: ArrivalCard
  // Milliseconds the title has left to grow. Null when it lands at once.
  approach: number | null
  landed: boolean
}

const OUT_MS = 600
// Covers an approach the game never ends.
const LOST_MS = 1500

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Growth curve from Star Big Title by GrakePch (MIT, github.com/GrakePch/star-big-title).
const growth = (p: number) => 0.015 + 0.985 * p ** 7 * (8 - 7 * p)
const GROW: Keyframe[] = Array.from({ length: 25 }, (_, i) => {
  const p = i / 24
  return { transform: `scale(${growth(p)})`, opacity: Math.min(1, p * 4) }
})

function Mark({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

interface ArrivalProps {
  show: ArrivalShow
  prefs: ArrivalPrefs
  skin: Skin
  room: Size
  t: T
  onDone: () => void
}

export function ArrivalTitle({ show, prefs, skin, room, t, onDone }: ArrivalProps) {
  const look = prefs.theme === 'screen' ? skin : prefs.theme
  const { card, landed, approach } = show
  const box = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLParagraphElement>(null)
  const [font, setFont] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const done = useRef(onDone)
  done.current = onDone
  // One hundredth of the height, on a screen no taller than 16:9.
  const u = Math.min(room.h, (room.w * 9) / 16) / 100

  useLayoutEffect(() => {
    let gone = false
    const fit = () => {
      const node = name.current
      if (gone || !node) return
      node.style.fontSize = '100px'
      const w = node.offsetWidth || 1
      const size = Math.min(u * 25 * prefs.size, (room.w * 0.7 * prefs.size * 100) / w)
      node.style.fontSize = `${size}px`
      setFont(size)
    }
    fit()
    void document.fonts.ready.then(fit)
    return () => void (gone = true)
  }, [card.title, u, room.w, prefs.size, look])

  useEffect(() => {
    if (landed || approach === null) return
    const grow = still() ? null : box.current?.animate(GROW, { duration: Math.max(1, approach), easing: 'linear', fill: 'both' })
    const lost = setTimeout(() => done.current(), approach + LOST_MS)
    return () => {
      grow?.cancel()
      clearTimeout(lost)
    }
  }, [landed, approach])

  useEffect(() => {
    if (!landed) return
    const out = setTimeout(() => setLeaving(true), prefs.hold * 1000)
    const end = setTimeout(() => done.current(), prefs.hold * 1000 + OUT_MS)
    return () => {
      clearTimeout(out)
      clearTimeout(end)
    }
  }, [landed, prefs.hold])

  const above = [card.full ?? (card.kind ? t(PLACE_KIND[card.kind]) : null), ...card.where].filter(Boolean).join(' · ')
  const { count } = card
  const word = count && (count.of === 'places' ? (count.n > 1 ? t('places') : t('place')) : count.n > 1 ? t('services') : t('service'))
  return (
    <div
      className={`arv arv--${prefs.at} arv--${prefs.color} arv--t-${look}${landed ? ' is-in' : ''}${leaving ? ' is-out' : ''}${prefs.names ? '' : ' arv--bare'}${room.w < 560 ? ' arv--small' : ''}`}
      style={{ '--u': `${u}px` }}
      role="status"
    >
      <div ref={box} className="arv-box" style={{ visibility: font ? undefined : 'hidden' }}>
        {above && <p className="arv-where">{above}</p>}
        <p ref={name} className="arv-name">
          {card.title}
        </p>
        <span className="arv-rule" aria-hidden="true" />
        {count && (
          <ul className="arv-services">
            <li className="arv-count">
              <b>{count.n}</b>
              <span>{word}</span>
            </li>
            {card.services.map((s, i) => (
              <li key={s.id} style={{ '--i': i + 1 }}>
                <span className="arv-mark">
                  <Mark d={SERVICE_ICON[s.id]} />
                  {s.n !== null && <b>×{s.n}</b>}
                </span>
                <span className="arv-label">{SERVICE_SIGN[s.id]}</span>
              </li>
            ))}
            {card.safe && (
              <li className="arv-safe" style={{ '--i': card.services.length + 1 }}>
                <span className="arv-mark">
                  <Mark d={SERVICE_ICON.armistice} />
                </span>
                <span className="arv-label">{SERVICE_SIGN.armistice}</span>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  )
}
