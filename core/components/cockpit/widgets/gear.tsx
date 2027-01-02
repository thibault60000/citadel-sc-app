import { ARMOR_SLOTS, loadout, moduleLabel, type ArmorSlot, type Loadout, type Weight } from '../../../lib/gear'
import { Stat, Tile, type TileState } from '../dials'
import { Glyph, type GlyphName } from '../glyphs'
import { Fit } from './fit'
import { Idle } from './flight'
import type { Room, WCtx } from './types'

const SLOT_GLYPH: Record<ArmorSlot, GlyphName> = { helmet: 'g-helmet', torso: 'g-torso', arms: 'g-arms', legs: 'g-legs' }
const slotName = (t: WCtx['t']): Record<ArmorSlot, string> => ({ helmet: t('Helmet'), torso: t('Torso'), arms: t('Arms'), legs: t('Legs') })
const weightName = (t: WCtx['t']): Record<Weight, string> => ({ light: t('Light'), medium: t('Medium'), heavy: t('Heavy') })

const prettyCls = (cls: string) =>
  cls
    .replace(/_\d{2}(?:_\d{2})*$/, '')
    .replace(/^[a-z]{3,4}_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())

const nameOf = (c: WCtx, cls: string) => c.bundle?.gear?.[cls.toLowerCase()] ?? prettyCls(cls)

function Held({ c, load }: { c: WCtx; load: Loadout }) {
  const heldSlot = load.slots.find((x) => x.held)
  const cls = load.hand ?? load.carried[0]
  const name = cls ? nameOf(c, cls) : c.t('Hands free')
  const mod = moduleLabel(heldSlot?.parts)
  return (
    <div className={`wd-held${load.hand ? ' is-out' : ''}`}>
      <Glyph name={cls ? 'g-weapon' : 'g-hand'} className="dk-ico" />
      <span className="wd-mate-id">
        <b>{name}</b>
        {cls && (
          <small>
            {load.hand ? c.t('In hand') : c.t('Holstered')}
            {mod ? ` · ${mod}` : ''}
          </small>
        )}
      </span>
    </div>
  )
}

export function Gear({ c, room }: { c: WCtx; room: Room }) {
  const load = loadout(c.party?.gear)
  if (!load) return <Idle glyph="g-helmet" />
  const env = c.v.player?.env
  const helmetWhere = c.party?.helmetWhere ?? (load.armor.helmet ? 'on' : 'off')
  const choking = !!env && !env.breathable && !c.v.aboard && helmetWhere !== 'on'
  const left = (key: string, glyph: GlyphName, n: number, rank: number) => ({
    key,
    rank,
    node: <Stat glyph={glyph} value={String(n)} lv={n ? 'ink' : key === 'oxy' ? 'off' : 'warn'} />,
  })
  const stats = (
    <Fit
      cell={[52, 24]}
      gap={4}
      items={[left('mags', 'g-mag', load.mags, 3), left('med', 'g-medpen', load.medpens, 2), left('oxy', 'g-o2', load.oxypens, 1)]}
    />
  )
  if (room.tier === 's' || room.h < 130)
    return (
      <div className="wd-gear">
        <Held c={c} load={load} />
        {stats}
      </div>
    )
  const slots = slotName(c.t)
  const weights = weightName(c.t)
  const helmetTag = helmetWhere === 'hook' ? c.t('Hip') : helmetWhere === 'hand' ? c.t('Hand') : undefined
  const armorTiles = [
    ...ARMOR_SLOTS.map((slot, i) => {
      const piece = load.armor[slot]
      const state: TileState = slot === 'helmet' && choking ? 'alert' : piece ? 'on' : slot === 'helmet' && helmetWhere === 'hook' ? 'warn' : 'off'
      const title = [slots[slot], piece && (nameOf(c, piece.cls) ?? (piece.weight && weights[piece.weight]))].filter(Boolean).join(' · ')
      return {
        key: slot,
        rank: 9 - i,
        node: (
          <Tile
            glyph={SLOT_GLYPH[slot]}
            state={state}
            blink={slot === 'helmet' && choking}
            title={title}
            label={slot === 'helmet' && !piece ? helmetTag : piece?.weight ? weights[piece.weight] : undefined}
          />
        ),
      }
    }),
    {
      key: 'backpack',
      rank: 5,
      node: (
        <Tile
          glyph="g-backpack"
          state={load.backpack ? 'on' : 'off'}
          title={load.backpack ? `${c.t('Backpack')} · ${nameOf(c, load.backpack.cls)}` : c.t('Backpack')}
          label={load.backpack?.weight ? weights[load.backpack.weight] : undefined}
        />
      ),
    },
    {
      key: 'undersuit',
      rank: 4,
      node: (
        <Tile
          glyph="g-undersuit"
          state={load.undersuit ? 'on' : 'off'}
          title={load.undersuit ? `${c.t('Undersuit')} · ${nameOf(c, load.undersuit)}` : c.t('Undersuit')}
        />
      ),
    },
  ]

  // Guns first: the log lists them in any order, and the tools would fill the list.
  const order = (slot: string) => (slot.startsWith('wep_stocked') ? 0 : slot === 'wep_sidearm' ? 1 : 2)
  const extraWeapons = load.slots
    .filter((s) => !s.held)
    .sort((a, b) => order(a.slot) - order(b.slot))
    .slice(0, room.h >= 300 ? 6 : 4)
  const showSlots = room.h >= 175 && extraWeapons.length > 0

  return (
    <div className={`wd-gear wd-gear--full${showSlots ? ' wd-gear--slots' : ''}`}>
      <Held c={c} load={load} />
      {showSlots && (
        <div className="wd-gear-slots">
          {extraWeapons.map((s) => {
            const mod = moduleLabel(s.parts)
            return (
              <div key={s.slot} className="wd-gear-slot">
                <small>{s.slot.startsWith('utility') ? c.t('UTIL') : s.slot === 'wep_sidearm' ? c.t('FIST') : c.t('WEAPON')}</small>
                <span>{nameOf(c, s.cls)}</span>
                {mod && <em>{mod}</em>}
              </div>
            )
          })}
        </div>
      )}
      {stats}
      <Fit cell={[40, 40]} gap={4} items={armorTiles} />
    </div>
  )
}
