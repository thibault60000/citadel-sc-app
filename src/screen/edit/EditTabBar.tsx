import { useState } from 'react'
import { Glyph, type GlyphName } from '@core/components/cockpit/glyphs'
import { emptyScene, templateFor, type Size, type Template } from '@core/components/cockpit/scenes'
import {
  activeTabOf,
  addTab,
  innerOf,
  MAX_TABS,
  removeTab,
  renameTab,
  selectTab,
  setTabAuto,
  tabsOf,
  type Scene,
  type Screen,
  type TabAuto,
} from '@core/lib/scene'
import type { T } from '../../ui'
import { AUTO_GLYPH, AUTO_LABEL } from '../TabBar'

const AUTO_CYCLE: (TabAuto | undefined)[] = [undefined, 'ship', 'ground', 'foot']

interface QuickPreset {
  id: 'copy' | 'empty' | Template
  label: string
  defaultName: string
  glyph: GlyphName
  auto?: TabAuto
}

const PRESETS: QuickPreset[] = [
  { id: 'copy', label: 'Duplicate tab', defaultName: 'Copy', glyph: 'g-layers' },
  { id: 'ship', label: 'In a ship', defaultName: 'Ship', glyph: 'g-hull', auto: 'ship' },
  { id: 'foot', label: 'On foot', defaultName: 'On foot', glyph: 'g-person', auto: 'foot' },
  { id: 'ground', label: 'Ground', defaultName: 'Ground', glyph: 'g-ground', auto: 'ground' },
  { id: 'map', label: 'Map & Contracts', defaultName: 'Map', glyph: 'g-map' },
  { id: 'salvage', label: 'Salvage', defaultName: 'Salvage', glyph: 'g-salvage' },
  { id: 'mining', label: 'Mining', defaultName: 'Mining', glyph: 'g-drill' },
  { id: 'social', label: 'Social', defaultName: 'Social', glyph: 'g-friends' },
  { id: 'stats', label: 'Session stats', defaultName: 'Stats', glyph: 'g-coins' },
  { id: 'empty', label: 'Empty tab', defaultName: 'New tab', glyph: 'g-screen' },
]

function presetScene(id: QuickPreset['id'], screen: Screen, size: Size): Scene {
  const { scene } = screen
  if (id === 'copy') return { ...scene, items: scene.items.map((it) => ({ ...it })) }
  const fresh = id === 'empty' ? emptyScene(innerOf(screen), scene.cols) : templateFor(id, size, scene.cols)
  return { ...fresh, skin: scene.skin }
}

export function EditTabBar({
  t,
  screen,
  size,
  onScreen,
  style,
}: {
  t: T
  screen: Screen
  size: Size
  onScreen: (next: Screen) => void
  style: { left: number; top: number; maxWidth: number }
}) {
  const tabs = tabsOf(screen)
  const active = activeTabOf(screen)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')

  const startRename = (tabId: string, current: string) => {
    setCreating(false)
    setEditingId(tabId)
    setDraft(current)
  }

  const commitRename = () => {
    if (editingId && draft.trim()) onScreen(renameTab(screen, editingId, draft.trim()))
    setEditingId(null)
  }

  const createFrom = (p: QuickPreset) => {
    const label = newName.trim() || t(p.defaultName)
    onScreen(addTab(screen, label, presetScene(p.id, screen, size), p.auto))
    setNewName('')
    setCreating(false)
  }

  const cycleAuto = () => {
    const idx = AUTO_CYCLE.indexOf(active.auto)
    const next = AUTO_CYCLE[(idx + 1) % AUTO_CYCLE.length]
    onScreen(setTabAuto(screen, active.id, next))
  }

  return (
    <div className="ed-tabs-wrap" style={style}>
      <div className="ed-tabs" role="tablist" aria-label={t('Screen tabs')}>
        {tabs.map((tab) => {
          const isOn = tab.id === active.id
          if (editingId === tab.id) {
            return (
              <input
                key={tab.id}
                className="ed-tab-input"
                value={draft}
                maxLength={28}
                autoFocus
                aria-label={t('Tab name')}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename()
                  else if (e.key === 'Escape') {
                    e.stopPropagation()
                    setEditingId(null)
                  }
                }}
              />
            )
          }
          return (
            <div key={tab.id} className={`ed-tab${isOn ? ' is-on' : ''}`}>
              <button
                type="button"
                role="tab"
                aria-selected={isOn}
                className="ed-tab-btn"
                onClick={() => (isOn ? startRename(tab.id, tab.name) : onScreen(selectTab(screen, tab.id)))}
                onDoubleClick={() => startRename(tab.id, tab.name)}
                title={isOn ? t('Click to rename this tab') : tab.name}
              >
                {tab.auto && <Glyph name={AUTO_GLYPH[tab.auto]} size={12} />}
                <span>{t(tab.name)}</span>
              </button>
              {isOn && (
                <>
                  <button
                    type="button"
                    className={`ed-tab-ico${tab.auto ? ' is-auto' : ''}`}
                    onClick={cycleAuto}
                    title={
                      tab.auto ? `${t(AUTO_LABEL[tab.auto])} · ${t('Click to change')}` : t('Auto-switch: Manual (click to bind to Ship / Ground / On foot)')
                    }
                  >
                    <Glyph name={tab.auto ? AUTO_GLYPH[tab.auto] : 'g-mode'} size={11} />
                  </button>
                  {tabs.length > 1 && (
                    <button
                      type="button"
                      className="ed-tab-ico ed-tab-del"
                      onClick={() => onScreen(removeTab(screen, tab.id))}
                      title={t('Delete this tab')}
                      aria-label={t('Delete this tab')}
                    >
                      ×
                    </button>
                  )}
                </>
              )}
            </div>
          )
        })}

        {tabs.length < MAX_TABS && (
          <button
            type="button"
            className={`ed-tab-add${creating ? ' is-on' : ''}`}
            onClick={() => setCreating((v) => !v)}
            title={t('Add a tab (On foot, In ship, Salvage, Mining…)')}
          >
            <Glyph name="g-plus" size={13} />
            <span>{t('Tab')}</span>
          </button>
        )}
      </div>

      {creating && (
        <div className="ed-tab-pop" role="dialog" aria-label={t('New tab')}>
          <div className="ed-tab-pop-top">
            <input
              type="text"
              maxLength={28}
              value={newName}
              autoFocus
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('Name (e.g. Salvage, On foot, Mining…)')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createFrom(PRESETS[0])
                else if (e.key === 'Escape') {
                  e.stopPropagation()
                  setCreating(false)
                }
              }}
            />
            <button type="button" className="ed-tab-ico" onClick={() => setCreating(false)} aria-label={t('Close')}>
              ×
            </button>
          </div>
          <div className="ed-tab-presets">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="ed-tab-preset" onClick={() => createFrom(p)}>
                <Glyph name={p.glyph} size={13} />
                <span>{t(p.label)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
