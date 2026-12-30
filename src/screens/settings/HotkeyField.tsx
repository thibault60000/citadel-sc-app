import { useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { useSettings } from '../../store'
import type { T } from '../../ui'

export function HotkeyField({ t }: { t: T }) {
  const [s, setS] = useSettings()
  const [hotkey, setHotkey] = useState(s.hotkey)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const save = async () => {
    try {
      await invoke('set_hotkey', { accel: hotkey })
      setS((o) => ({ ...o, hotkey }))
      setError(null)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch {
      setError(t('Shortcut taken by another program, or mistyped (example: Alt+Shift+C).'))
    }
  }
  return (
    <label className="field">
      <span className="row">
        <input className="input input--mono" value={hotkey} onChange={(e) => setHotkey(e.target.value)} spellCheck={false} />
        <button className="btn btn--sm" disabled={hotkey === s.hotkey} onClick={save}>
          {saved ? t('Saved') : t('Save')}
        </button>
      </span>
      <small className="muted">{t('It makes the overlay clickable over the game; Escape hands control back to the game.')}</small>
      {error && <small className="pass-error">{error}</small>}
    </label>
  )
}
