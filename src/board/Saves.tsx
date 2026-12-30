import { useState } from 'react'
import { settle, savesOf, shortId, type Size } from '@core/components/cockpit/scenes'
import { MAX_SAVES, sceneFor, type SavedScene, type Scene } from '@core/lib/scene'
import { useSettings } from '../store'
import type { T } from '../ui'

export function Saves({ t, scene, size, onLoad }: { t: T; scene: Scene; size: Size; onLoad: (s: Scene) => void }) {
  const [s, setS] = useSettings()
  const saves = savesOf(s.sceneSaves)
  const [name, setName] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [drop, setDrop] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const put = (next: SavedScene[]) => setS((o) => ({ ...o, sceneSaves: next }))
  const flash = (id: string) => {
    setDone(id)
    setTimeout(() => setDone((d) => (d === id ? null : d)), 1600)
  }

  const load = (v: SavedScene) => {
    onLoad(settle(sceneFor(v.scene, size.w, size.h), size))
    flash(v.id)
  }
  const patch = (id: string, change: Partial<SavedScene>) => put(saves.map((x) => (x.id === id ? { ...x, ...change } : x)))
  const replace = (v: SavedScene) => {
    patch(v.id, { w: size.w, h: size.h, at: Date.now(), scene })
    flash(v.id)
  }

  const same = saves.find((x) => x.name.toLowerCase() === name.trim().toLowerCase())
  const keep = () => {
    if (!name.trim()) return
    if (same) replace(same)
    else {
      const fresh: SavedScene = { id: shortId(), name: name.trim(), w: size.w, h: size.h, at: Date.now(), scene }
      put([fresh, ...saves].slice(0, MAX_SAVES))
      flash(fresh.id)
    }
    setName('')
  }
  const date = (ms: number) => new Date(ms).toLocaleDateString(s.lang, { day: 'numeric', month: 'short' })

  return (
    <div className="scn-saves">
      <p className="muted small">{t('Keep this layout under a name to find it later, or put it on another screen: it adapts to its shape.')}</p>
      <form
        className="scn-save-new"
        onSubmit={(e) => {
          e.preventDefault()
          keep()
        }}
      >
        <input value={name} maxLength={40} placeholder={t('Name: Combat, Mining, Stream…')} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn--sm" disabled={!name.trim() || (!same && saves.length >= MAX_SAVES)}>
          {same ? t('Replace') : t('Save')}
        </button>
      </form>

      {!saves.length ? (
        <p className="muted small scn-saves-none">{t('No saved layout yet.')}</p>
      ) : (
        <ul className="scn-save-list">
          {saves.map((v) => (
            <li key={v.id} className={done === v.id ? 'is-done' : undefined}>
              {renaming === v.id ? (
                <input
                  autoFocus
                  defaultValue={v.name}
                  maxLength={40}
                  aria-label={t('New name')}
                  onBlur={(e) => {
                    const n = e.target.value.trim()
                    if (n) patch(v.id, { name: n })
                    setRenaming(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    if (e.key === 'Escape') {
                      e.stopPropagation()
                      setRenaming(null)
                    }
                  }}
                />
              ) : (
                <button className="scn-save-name" onClick={() => load(v)} title={t('Load on this screen')}>
                  <strong>{v.name}</strong>
                  <span className="muted mono">
                    {v.w} × {v.h} · {t('{n} items', { n: v.scene.items.length })} · {date(v.at)}
                  </span>
                </button>
              )}
              <span className="scn-save-tools">
                <button className="link-btn" onClick={() => load(v)}>
                  {done === v.id ? t('Done') : t('Load')}
                </button>
                <button className="link-btn" onClick={() => setRenaming(v.id)}>
                  {t('Rename')}
                </button>
                <button className="link-btn" onClick={() => replace(v)} title={t('Replace with the current layout')}>
                  {t('Replace')}
                </button>
                {drop === v.id ? (
                  <button
                    className="link-btn ed-danger"
                    onClick={() => {
                      put(saves.filter((x) => x.id !== v.id))
                      setDrop(null)
                    }}
                  >
                    {t('Delete?')}
                  </button>
                ) : (
                  <button className="link-btn" onClick={() => setDrop(v.id)}>
                    {t('Delete')}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(s.screens?.length ?? 0) > 1 && <p className="muted small">{t('Layouts are shared by the overlay and all your screens.')}</p>}
    </div>
  )
}
