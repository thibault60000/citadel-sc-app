import { useEffect, useState } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import type { Party, Stage } from '@core/lib/party'
import { APP_NAME } from '../store'
import { Icon, type T } from '../ui'
import '../styles/waiting.css'

const MAX_NAMES = 4

const BADGE: Record<Stage, [string, string]> = {
  off: ['is-off', 'Game not running'],
  menu: ['is-menu', 'In the main menu'],
  loading: ['is-loading', 'Loading'],
  playing: ['is-off', 'Waiting for the game'],
}

// The game never lists the whole group: these are the members it named.
function groupOf(party: Party | null): { names: string[]; least: number } | null {
  if (!party?.grouped) return null
  const names = [...new Set([party.invitedBy, ...party.seen.map((x) => x.name), ...(party.crew ?? [])])].filter((n): n is string => !!n && n !== party.handle)
  return { names, least: Math.max(names.length, party.near) + 1 }
}

function useClock(loc: string) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return {
    time: now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }),
    date: now.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }),
    second: now.getSeconds(),
  }
}

function Badge({ t, stage }: { t: T; stage: Stage }) {
  const [tone, word] = BADGE[stage]
  return (
    <span className={`wt-badge ${tone}`} role="status">
      <i /> {t(word)}
    </span>
  )
}

function Crew({ t, party }: { t: T; party: Party | null }) {
  const group = groupOf(party)
  if (!group) return null
  const more = group.names.length - MAX_NAMES
  return (
    <div className="wt-crew">
      <b>
        <Glyph name="g-group" /> {group.least > 1 ? t('Group of {n} or more', { n: group.least }) : t('In a group')}
      </b>
      {group.names.length > 0 && (
        <span>
          {group.names.slice(0, MAX_NAMES).join(' · ')}
          {more > 0 && ` +${more}`}
        </span>
      )}
    </div>
  )
}

interface Props {
  t: T
  loc: string
  stage: Stage
  party: Party | null
}

// Fills a screen while there is nothing to fly.
export function Waiting({ t, loc, stage, party, w, h, onDismiss }: Props & { w: number; h: number; onDismiss?: () => void }) {
  const { time, date, second } = useClock(loc)
  const strip = w > h * 2.6
  // The clock sets the scale: 12-hour times are longer.
  const long = 5 / Math.max(5, time.length)
  const unit = strip ? Math.min(h * 0.95, w * 0.23 * long) : Math.min(h * 0.6, w * 0.42 * long)
  return (
    <div
      className={`wt${strip ? ' wt--strip' : ''}`}
      style={{ width: w, height: h, fontSize: unit }}
      onClick={onDismiss}
      title={onDismiss && t('Tap to see the widgets')}
    >
      <div className="wt-side">
        <div className="wt-brand">
          <Icon name="i-logo" size={Math.round(unit * 0.15)} />
          <strong>{APP_NAME}</strong>
        </div>
        <Badge t={t} stage={stage} />
      </div>
      <time className="wt-time">{time}</time>
      <div className="wt-side wt-side--end">
        <div className="wt-date">
          <span>{date}</span>
          <i style={{ '--s': second / 59 }} />
        </div>
        <Crew t={t} party={party} />
      </div>
    </div>
  )
}

// On top of the game, a small card that leaves its menu visible.
export function WaitingCard({ t, loc, stage, party }: Props) {
  const { time, date } = useClock(loc)
  return (
    <div className="wt-card">
      <Badge t={t} stage={stage} />
      <time>{time}</time>
      <small>{date}</small>
      <Crew t={t} party={party} />
    </div>
  )
}
