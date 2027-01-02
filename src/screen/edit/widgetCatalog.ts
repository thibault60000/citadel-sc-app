import type { GlyphName } from '@core/components/cockpit/glyphs'
import { WIDGETS } from '@core/components/cockpit/widgets'
import type { WidgetDef, WidgetId } from '@core/components/cockpit/widgets/types'
import type { T } from '@core/i18n'
import type { Lang } from '@core/i18n/languages'
import keywords from './keywords.json'

export type CatId = 'flight' | 'ship' | 'ground' | 'person' | 'ops' | 'social'

interface SubCatDef {
  id: string
  name: string
  ids: WidgetId[]
}

export interface CatDef {
  id: CatId
  name: string
  glyph: GlyphName
  tone: 'blue' | 'cyan' | 'green' | 'amber' | 'violet'
  subs: SubCatDef[]
}

export const HEAVY_3D_WIDGETS = new Set<WidgetId>(['starMap', 'shipHolo', 'bodyHolo'])

export const CATEGORIES: CatDef[] = [
  {
    id: 'flight',
    name: 'Flight',
    glyph: 'g-speed',
    tone: 'blue',
    subs: [
      { id: 'instruments', name: 'Instruments', ids: ['speed', 'throttle', 'heading', 'altitude', 'g', 'basicsStrip', 'guide'] },
      { id: 'analog', name: 'Dials', ids: ['compass', 'altimeter', 'drums', 'recorder'] },
      { id: 'fuelqt', name: 'Fuel & QT', ids: ['tanks', 'fuelGauges', 'quantum', 'qdrive', 'destination'] },
    ],
  },
  {
    id: 'ship',
    name: 'Ship',
    glyph: 'g-hull',
    tone: 'cyan',
    subs: [
      { id: 'mfd3d', name: '3D & MFD', ids: ['shipHolo', 'mfd', 'shipWheel'] },
      { id: 'defense', name: 'Defence & alerts', ids: ['shields', 'shieldMap', 'hull', 'alarm', 'threatBanner', 'cautions', 'lights'] },
      { id: 'controls', name: 'Systems', ids: ['power', 'switches', 'gearLever', 'mode', 'keys', 'assists'] },
      { id: 'weapons', name: 'Armament', ids: ['weapons', 'countermeasures', 'gunnery'] },
    ],
  },
  {
    id: 'ground',
    name: 'Ground',
    glyph: 'g-ground',
    tone: 'amber',
    subs: [
      { id: 'drive', name: 'Driving & armor', ids: ['groundSpeed', 'groundStrip', 'groundArmor'] },
      { id: 'utility', name: 'Controls & ROC', ids: ['groundControls', 'groundMining'] },
    ],
  },
  {
    id: 'person',
    name: 'Custom',
    glyph: 'g-person',
    tone: 'green',
    subs: [
      { id: 'gear3d', name: '3D & loadout', ids: ['bodyHolo', 'gear', 'headset'] },
      { id: 'vitals', name: 'Health', ids: ['vitals', 'rings', 'cardio', 'quad'] },
      { id: 'env', name: 'Air & Zone', ids: ['env', 'readout', 'zone'] },
    ],
  },
  {
    id: 'ops',
    name: 'Map & trades',
    glyph: 'g-map',
    tone: 'amber',
    subs: [
      { id: 'nav', name: 'Map & missions', ids: ['starMap', 'whereami', 'contract', 'drops'] },
      { id: 'money', name: 'Money & session', ids: ['wallet', 'session', 'ledger', 'history'] },
      { id: 'trades', name: 'Mining & scan', ids: ['mining', 'miningScan', 'refinery', 'salvage', 'scanning'] },
    ],
  },
  {
    id: 'social',
    name: 'Social & Sys',
    glyph: 'g-friends',
    tone: 'violet',
    subs: [
      { id: 'crew', name: 'Party & friends', ids: ['friends', 'group', 'eventLog'] },
      { id: 'sys', name: 'Server & tools', ids: ['serverHealth', 'perf', 'clock', 'value', 'link'] },
    ],
  },
]

const BY_ID = new Map<WidgetId, WidgetDef>(WIDGETS.map((w) => [w.id, w]))

export interface CatalogEntry {
  def: WidgetDef
  cat: CatDef
  subId: string
  subName: string
}

export const CATALOG: CatalogEntry[] = (() => {
  const out: CatalogEntry[] = []
  const seen = new Set<WidgetId>()
  for (const cat of CATEGORIES) {
    for (const sub of cat.subs) {
      for (const id of sub.ids) {
        const def = BY_ID.get(id)
        if (!def || seen.has(id)) continue
        seen.add(id)
        out.push({
          def,
          cat,
          subId: sub.id,
          subName: sub.name,
        })
      }
    }
  }
  // Widgets missing from the categories above still show up.
  for (const def of WIDGETS) {
    if (seen.has(def.id)) continue
    const catId: CatId = def.family === 'session' ? 'social' : def.family
    const cat = CATEGORIES.find((c) => c.id === catId) ?? CATEGORIES[0]
    out.push({
      def,
      cat,
      subId: 'other',
      subName: 'Other',
    })
  }
  return out
})()

export function countInCat(catId: CatId): number {
  return CATALOG.reduce((n, e) => n + (e.cat.id === catId ? 1 : 0), 0)
}

const KEYWORDS: Partial<Record<Lang, Partial<Record<string, string>>>> = keywords

export function searchCatalog(query: string, lang: Lang, t: T): CatalogEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  return CATALOG.filter(({ def, cat, subName }) => {
    const labels = [def.name, def.short, cat.name, subName]
    const words = [...labels, ...labels.map((label) => t(label)), KEYWORDS.en?.[def.id], KEYWORDS[lang]?.[def.id]].join(' ').toLowerCase()
    return terms.every((term) => words.includes(term))
  })
}
