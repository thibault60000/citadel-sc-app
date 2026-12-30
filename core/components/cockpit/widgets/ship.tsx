import {
  ANNUNCIATORS,
  countermeasure,
  isLit,
  POWER_SYSTEMS,
  shipOf,
  withoutId,
  type AnnunciatorId,
  type Light,
  type PowerSystem,
  type TelemetryView,
} from '../../../lib/telemetry'
import { Bar, Dial, lvOf, Stat, Tile, type TileState } from '../dials'
import type { GlyphName } from '../glyphs'
import type { ShipKey } from '../link'
import { Fit } from './fit'
import { Idle, pct } from './flight'
import type { Room, WCtx } from './types'

export const hitOf = (v: TelemetryView) => isLit(shipOf(v)?.annunciators?.hit)

export function Shields({ c, room }: { c: WCtx; room: Room }) {
  const sh = shipOf(c.v)?.shields
  if (!sh) return <Idle glyph="g-shield" />
  const dial = <Dial glyph="g-shield" ratio={sh.level} lv={lvOf(sh.level)} value={pct(c, sh.level)} unit="%" flash={hitOf(c.v)} />
  if (room.tier === 's' || sh.faces.length < 2) return dial
  return (
    <div className={room.wide ? 'wd-split' : 'wd-stack'}>
      <div className="wd-split-side">{dial}</div>
      <Fit
        cell={[96, 18]}
        gap={4}
        items={sh.faces.map((x, i) => ({ key: String(i), rank: -x, node: <Bar mark={i + 1} ratio={x} value={pct(c, x)} unit="%" /> }))}
      />
    </div>
  )
}

export function Hull({ c }: { c: WCtx }) {
  const h = shipOf(c.v)?.hull
  if (h === null || h === undefined) return <Idle glyph="g-hull" />
  return <Dial glyph="g-hull" ratio={h} lv={lvOf(h, 0.5, 0.25)} value={pct(c, h)} unit="%" flash={hitOf(c.v)} />
}

const ANN: Record<AnnunciatorId, string> = {
  pwr: 'Power output',
  thr: 'Thrusters',
  shld: 'Shields',
  wpn: 'Weapons',
  cool: 'Cooling',
  qdrv: 'Quantum drive',
  radr: 'Radar',
  prox: 'Proximity',
  hit: 'Hits',
  misl: 'Missiles',
}
const LIGHT_TILE: Record<Light, TileState> = {
  nominal: 'on',
  off: 'off',
  minor: 'warn',
  'minor-flash': 'warn',
  major: 'alert',
  'major-flash': 'alert',
  unknown: 'none',
}
const LIGHT_RANK: Record<Light, number> = { 'major-flash': 4, major: 3, 'minor-flash': 2, minor: 1, nominal: 0, off: -1, unknown: -2 }

export function Lights({ c }: { c: WCtx }) {
  const ann = shipOf(c.v)?.annunciators
  if (!ann) return <Idle glyph="g-alert" />
  return (
    <Fit
      cell={[46, 30]}
      gap={4}
      items={ANNUNCIATORS.map((a) => ({
        key: a,
        rank: LIGHT_RANK[ann[a]],
        node: <Tile code={a.toUpperCase()} state={LIGHT_TILE[ann[a]]} blink={ann[a].endsWith('flash')} title={c.t(ANN[a])} />,
      }))}
    />
  )
}

const POWER_GLYPH: Record<PowerSystem, GlyphName> = {
  powerplants: 'g-power',
  engines: 'g-engine',
  shield_generators: 'g-shield',
  shield_emitters: 'g-signal',
  weapons: 'g-weapon',
  coolers: 'g-cooler',
  sensors: 'g-radar',
  life_support: 'g-life',
  gravity_generators: 'g-gravity',
}
const POWER_NAME: Record<PowerSystem, string> = {
  powerplants: 'Power plant',
  engines: 'Engines',
  shield_generators: 'Shields',
  shield_emitters: 'Emitters',
  weapons: 'Weapons',
  coolers: 'Coolers',
  sensors: 'Radar',
  life_support: 'Life support',
  gravity_generators: 'Gravity',
}

export function Power({ c }: { c: WCtx }) {
  const p = shipOf(c.v)?.power
  if (!p) return <Idle glyph="g-power" />
  return (
    <Fit
      cell={[40, 40]}
      gap={4}
      items={POWER_SYSTEMS.map((s, i) => ({
        key: s,
        rank: (p[s] ? 0 : 10) - i * 0.1,
        node: <Tile glyph={POWER_GLYPH[s]} state={p[s] ? 'on' : 'off'} title={c.t(POWER_NAME[s])} />,
      }))}
    />
  )
}

function KeyTile({ c, k, labels }: { c: WCtx; k: ShipKey; labels: boolean }) {
  const st: TileState = k.state === 'on' ? 'on' : k.state === 'off' ? 'off' : 'none'
  return (
    <Tile
      glyph={k.glyph}
      label={labels ? c.t(k.label) : undefined}
      title={c.commands ? c.t(k.label) : `${c.t(k.label)} · ${c.t('Commands turned off in the settings')}`}
      state={st}
      onPress={c.commands ? k.press : undefined}
      disabled={!k.ready && !k.pending}
      pending={k.pending}
      late={k.late}
    />
  )
}

export function KeyGrid({ c, keys, room, glyph }: { c: WCtx; keys: ShipKey[]; room: Room; glyph: GlyphName }) {
  if (!keys.length) return <Idle glyph={glyph} />
  const labels = room.tier === 'l'
  return (
    <Fit
      cell={labels ? [84, 64] : [40, 40]}
      items={keys.map((k) => ({ key: k.fn.id, rank: k.state === 'unknown' ? 0 : 1, node: <KeyTile c={c} k={k} labels={labels} /> }))}
    />
  )
}

export function Keys({ c, room }: { c: WCtx; room: Room }) {
  if (!c.v.aboard) return <Idle glyph="g-hand" />
  return <KeyGrid c={c} keys={c.keys} room={room} glyph="g-hand" />
}

// Drops the entity id and the maker's code from a class name.
export const prettyClass = (name: string) =>
  withoutId(name)
    .replace(/^[A-Z]{3,5}_/, '')
    .replace(/_/g, ' ')

export function Weapons({ c, room }: { c: WCtx; room: Room }) {
  const w = c.v.weapons
  if (!w?.weapons.length) return <Idle glyph="g-weapon" />
  const ready = w.weapons.filter((x) => x.ready).length
  const names = room.tier === 'l'
  return (
    <div className="wd-stack">
      <div className="wd-head-row">
        <Stat glyph="g-weapon" value={`${ready}/${w.weapons.length}`} lv={ready ? 'good' : 'warn'} />
        <Stat glyph="g-gimbal" value={String(w.preset.index + 1)} />
      </div>
      <Fit
        cell={names ? [120, 26] : [34, 30]}
        gap={4}
        items={w.weapons.map((x, i) => ({
          key: String(i),
          rank: x.inPreset ? 1 : 0,
          node: names ? (
            <div className={`wd-weapon is-${x.ready ? 'on' : x.powered ? 'warn' : 'off'}`} title={prettyClass(x.name)}>
              <i />
              <b>{i + 1}</b>
              <span>{prettyClass(x.name)}</span>
            </div>
          ) : (
            <Tile code={String(i + 1)} state={x.ready ? 'on' : x.powered ? 'warn' : 'off'} title={prettyClass(x.name)} />
          ),
        }))}
      />
    </div>
  )
}

export function Countermeasures({ c, room }: { c: WCtx; room: Room }) {
  const cms = c.v.weapons?.countermeasures
  if (!cms?.length) return <Idle glyph="g-flare" />
  const one = (type: 'decoy' | 'noise', glyph: GlyphName) => {
    const x = countermeasure(c.v, type)
    return <Stat glyph={glyph} value={x === undefined ? '—' : c.f.num(x)} lv={x === 0 ? 'alert' : x !== undefined && x < 5 ? 'warn' : 'ink'} />
  }
  return (
    <div className={room.wide ? 'wd-cols' : 'wd-rows'}>
      {one('decoy', 'g-flare')}
      {one('noise', 'g-pulse')}
    </div>
  )
}
