import { useState } from 'react'
import type { Placed } from '../../../lib/board'
import { shipOf, type AnnunciatorId, type Light } from '../../../lib/telemetry'
import { Glyph } from '../glyphs'
import type { ShipKey } from '../link'
import { Lines } from './guides'
import { linesOf } from './mfdLines'
import { CommsPage, IfcsPage, PowerPage, SelfPage, WeaponsPage } from './mfdPages'
import type { Room, WCtx } from './types'

export type MfdPage = 'self' | 'power' | 'ifcs' | 'weapons' | 'flight' | 'nav' | 'shields' | 'comms' | 'pilot'

const PAGES: [id: MfdPage, name: string][] = [
  ['self', 'Self Status'],
  ['power', 'Power Management'],
  ['ifcs', 'Configuration'],
  ['weapons', 'Armament'],
  ['flight', 'Flight'],
  ['nav', 'Navigation'],
  ['shields', 'Shields'],
  ['comms', 'Com-Links'],
  ['pilot', 'Character'],
]
const pageNamed = (id: string | undefined) => PAGES.find((p) => p[0] === id)?.[0] ?? null

const ANN_LEFT: [AnnunciatorId, string][] = [
  ['pwr', 'PWR'],
  ['wpn', 'WPN'],
  ['thr', 'THR'],
  ['shld', 'SHLD'],
  ['cool', 'COOL'],
]
const ANN_RIGHT: [AnnunciatorId, string][] = [
  ['qdrv', 'QTM'],
  ['radr', 'RADR'],
  ['prox', 'PROX'],
  ['hit', 'HIT'],
  ['misl', 'MISL'],
]

// Narrow screens only have room for one half of the lights.
function lightsFor(page: MfdPage, width: number) {
  if (width >= 460) return [...ANN_LEFT, ...ANN_RIGHT]
  return ['power', 'weapons', 'nav', 'comms'].includes(page) ? ANN_RIGHT : ANN_LEFT
}

function lightClass(light: Light | undefined): string {
  if (!light || light === 'off' || light === 'unknown') return ''
  if (light.startsWith('major')) return ' is-major'
  return light.startsWith('minor') ? ' is-minor' : ' is-ok'
}

const SIDE = ['gear', 'lights', 'vtol', 'nav', 'shields', 'weapons', 'engines', 'decoupled']

function SideKey({ c, k }: { c: WCtx; k: ShipKey }) {
  const word = c.t(k.label)
  return (
    <button
      type="button"
      className={`mf-key${k.state === 'on' ? ' is-on' : ''}${k.pending ? ' is-pending' : ''}`}
      title={word}
      aria-label={word}
      aria-pressed={k.state === 'on'}
      disabled={!c.commands || !k.ready}
      onClick={k.press}
    >
      <Glyph name={k.glyph} className="dk-ico" />
    </button>
  )
}

function SideKeys({ c, keys }: { c: WCtx; keys: ShipKey[] }) {
  return (
    <div className="mf-col">
      {keys.map((k) => (
        <SideKey key={k.fn.id} c={c} k={k} />
      ))}
    </div>
  )
}

function PageBody({ c, page, room, keys }: { c: WCtx; page: MfdPage; room: Room; keys: Map<string, ShipKey> }) {
  const ship = shipOf(c.v)
  if (page === 'self' && ship) return <SelfPage c={c} ship={ship} room={room} />
  if (page === 'power' && ship?.power) return <PowerPage c={c} power={ship.power} keys={keys} />
  if (page === 'ifcs' && ship?.assists) return <IfcsPage c={c} ship={ship} assists={ship.assists} keys={keys} />
  if (page === 'weapons' && c.v.weapons) return <WeaponsPage c={c} weapons={c.v.weapons} />
  if (page === 'comms') return <CommsPage c={c} />
  return <Lines lines={linesOf(c, page)} />
}

export function Mfd({ c, it, room }: { c: WCtx; it: Placed; room: Room }) {
  const [picked, setPicked] = useState<MfdPage | null>(() => pageNamed(it.text))
  const [menuOpen, setMenuOpen] = useState(false)
  const page = picked ?? (c.v.aboard ? 'self' : 'pilot')
  const index = PAGES.findIndex(([id]) => id === page)
  const show = (next: MfdPage) => {
    setMenuOpen(false)
    setPicked(next)
  }
  const step = (dir: -1 | 1) => show(PAGES[(index + dir + PAGES.length) % PAGES.length][0])

  const annunciators = shipOf(c.v)?.annunciators
  const sides = room.w >= 540 && room.h >= 260
  const byId = new Map(c.keys.map((k) => [k.fn.id, k]))
  const sideKeys = SIDE.map((id) => byId.get(id)).filter((x): x is ShipKey => !!x)

  return (
    <div className={`mf${sides ? ' mf--sides' : ''}`}>
      <div className="mf-ann" aria-label="Annunciators">
        {lightsFor(page, room.w).map(([id, label]) => (
          <span key={id} className={`mf-ann-dot${lightClass(annunciators?.[id])}`}>
            {label}
          </span>
        ))}
      </div>

      <div className="mf-mid">
        {sides && <SideKeys c={c} keys={sideKeys.slice(0, 4)} />}
        <div className="mf-screen">
          <PageBody c={c} page={page} room={room} keys={byId} />
          {menuOpen && (
            <div className="mf-menu" role="menu">
              {PAGES.map(([id, name]) => (
                <button key={id} type="button" role="menuitem" className={id === page ? 'is-on' : undefined} onClick={() => show(id)}>
                  {c.t(name)}
                </button>
              ))}
            </div>
          )}
        </div>
        {sides && <SideKeys c={c} keys={sideKeys.slice(4, 8)} />}
      </div>

      <div className="mf-foot">
        <button type="button" className="mf-arrow" aria-label={c.t('Previous page')} onClick={() => step(-1)}>
          ‹
        </button>
        <button type="button" className="mf-pick" onClick={() => setMenuOpen((o) => !o)}>
          {c.t(PAGES[index][1])}
        </button>
        <button type="button" className="mf-arrow" aria-label={c.t('Next page')} onClick={() => step(1)}>
          ›
        </button>
      </div>
    </div>
  )
}
