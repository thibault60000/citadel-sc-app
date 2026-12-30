import { ASSIST_FUNCTIONS, GUNNERY_FUNCTIONS, isAxisAction, visibleActions, type ActionGroup, type GameAction } from '../../../lib/telemetry'
import { Tile } from '../dials'
import type { GlyphName } from '../glyphs'
import type { Acts, Telemetry } from '../link'
import { actionLabel } from '../words'
import { Fit } from './fit'
import { Idle } from './flight'
import { KeyGrid } from './ship'
import type { Room, WCtx } from './types'

export function Tuning({ c, room, gunnery }: { c: WCtx; room: Room; gunnery: boolean }) {
  const glyph = gunnery ? 'g-crosshair' : 'g-assist'
  if (!c.tel || !c.v.aboard) return <Idle glyph={glyph} />
  return <TuningKeys c={c} tel={c.tel} room={room} gunnery={gunnery} />
}

function TuningKeys({ c, tel, room, gunnery }: { c: WCtx; tel: Telemetry; room: Room; gunnery: boolean }) {
  const keys = c.host.useShipKeys(tel, c.commands, gunnery ? GUNNERY_FUNCTIONS : ASSIST_FUNCTIONS)
  return <KeyGrid c={c} keys={keys} room={room} glyph={gunnery ? 'g-crosshair' : 'g-assist'} />
}

const TRADE: Record<'mining' | 'salvage' | 'scanning' | 'headset', { mode?: string; set?: string; glyph: GlyphName }> = {
  mining: { mode: 'mining', set: 'v_set_mining_mode', glyph: 'g-drill' },
  salvage: { mode: 'salvage', set: 'v_set_salvage_mode', glyph: 'g-salvage' },
  scanning: { mode: 'scanning', set: 'v_set_scan_mode', glyph: 'g-radar' },
  headset: { glyph: 'g-vr' },
}
type Trade = keyof typeof TRADE

function face(name: string): { glyph?: GlyphName; code?: string } {
  const module = /consumable_?(\d)$|module_?(\d)$/.exec(name)
  if (module) return { code: module[1] ?? module[2] }
  if (/(inc|increase|_up)(_|$)/.test(name)) return { code: '+' }
  if (/(dec|decrease|_down)(_|$)/.test(name)) return { code: '−' }
  if (/jettison/.test(name)) return { glyph: 'g-alert' }
  if (/helmet/.test(name)) return { glyph: 'g-helmet' }
  if (/hmd|vr_|theat/.test(name)) return { glyph: 'g-vr' }
  if (/recenter/.test(name)) return { glyph: 'g-reset' }
  if (/foip/.test(name)) return { glyph: 'g-radio' }
  if (/scan/.test(name)) return { glyph: 'g-radar' }
  if (/salvage|beam|head/.test(name)) return { glyph: 'g-salvage' }
  if (/mining|laser/.test(name)) return { glyph: 'g-drill' }
  if (/inventory|pit_/.test(name)) return { glyph: 'g-mobi' }
  return { glyph: 'g-hand' }
}

function ActTile({ c, a, acts, label }: { c: WCtx; a: GameAction; acts: Acts; label: boolean }) {
  const { glyph, code } = face(a.name)
  const word = actionLabel(c.t, a.name)
  return (
    <Tile
      glyph={glyph}
      code={code}
      label={label ? word : undefined}
      title={word}
      state="none"
      flash={acts.flash(a.name)}
      disabled={!acts.can(a.name)}
      onPress={() => acts.send(a.name, a.holdable ? { holdMs: 600 } : undefined)}
    />
  )
}

export function TradePad({ c, room, trade }: { c: WCtx; room: Room; trade: Trade }) {
  if (!c.tel?.catalog || !c.commands) return <Idle glyph={TRADE[trade].glyph} />
  return <Pad c={c} tel={c.tel} room={room} trade={trade} />
}

function Pad({ c, tel, room, trade }: { c: WCtx; tel: Telemetry; room: Room; trade: Trade }) {
  const acts = c.host.useActions(tel, c.commands)
  const def = TRADE[trade]
  const refused = new Set(tel.catalog?.refused ?? [])
  // Axes are listed by the game but refused.
  const list = visibleActions(tel.catalog?.actions ?? [], false, trade as ActionGroup)
    .flatMap((g) => g.actions)
    .filter((a) => a.name !== def.set && !refused.has(a.name) && !isAxisAction(a.name))
    .sort((x, y) => Number(!face(x.name).code) - Number(!face(y.name).code) || x.name.localeCompare(y.name))
  if (!list.length) return <Idle glyph={def.glyph} />
  const active = !def.mode || tel.view.player?.mode === def.mode
  const label = room.tier === 'l'
  const items = list.map((a, i) => ({ key: a.name, rank: -i, node: <ActTile c={c} a={a} acts={acts} label={label} /> }))
  if (def.set && acts.has(def.set))
    items.unshift({
      key: def.set,
      rank: 1,
      node: (
        <Tile
          glyph={def.glyph}
          label={label ? actionLabel(c.t, def.set) : undefined}
          state={active ? 'on' : 'off'}
          title={actionLabel(c.t, def.set)}
          disabled={active || !acts.can(def.set)}
          onPress={() => acts.send(def.set!)}
        />
      ),
    })
  return <Fit cell={label ? [84, 64] : [40, 40]} items={items} />
}
