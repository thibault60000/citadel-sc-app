import { useState } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { Glyph } from '@core/components/cockpit/glyphs'
import { Panel, Reading } from '../instruments'
import { loadSchemaFile, record, type Telemetry } from '../telemetry'
import type { T } from '../ui'

export function SchemaPanel({ t, tel, onDone }: { t: T; tel: Telemetry; onDone: () => void }) {
  const [msg, setMsg] = useState<string | null>(null)
  const r = tel.report
  const custom = !!r && r.schema.source !== 'bundled'

  const loadFile = async () => {
    const file = await open({ multiple: false, filters: [{ name: 'FileDescriptorSet', extensions: ['desc', 'pb', 'protoset'] }] })
    if (typeof file !== 'string') return
    try {
      const info = await loadSchemaFile(file, null)
      setMsg(t('Schema loaded: {n} sections.', { n: info.sections.length }))
    } catch (e) {
      setMsg(t('Error: {msg}', { msg: String(e) }))
    }
    onDone()
  }

  const restoreBundled = async () => {
    await loadSchemaFile(null, null).catch(() => null)
    setMsg(t('Back to the app’s schema.'))
    onDone()
  }

  const toggleRecording = async () => {
    try {
      const path = await record(!r?.recording)
      setMsg(r?.recording ? t('Capture saved: {path}', { path: path ?? '' }) : null)
    } catch (e) {
      setMsg(t('Error: {msg}', { msg: String(e) }))
    }
  }

  return (
    <Panel glyph="g-file" title={t('Schema and capture')}>
      <div className="rd-list">
        <Reading glyph="g-file" label={t('Schema in use')} value={r?.schema.build ?? '?'} hint={custom ? t('loaded file') : t('bundled with the app')} />
        <Reading glyph="g-signal" label={t('Known sections')} value={String(r?.schema.sections.length ?? 0)} />
      </div>
      <p className="pn-note">
        {t(
          'The schema describes the game’s data. It’s extracted from the game every patch (sc_make_proto tool); a newer file can be loaded here, without waiting for an app update.',
        )}
      </p>
      <div className="row">
        <button className="btn btn--ghost btn--sm" onClick={() => void loadFile()}>
          <Glyph name="g-file" size={14} /> {t('Load a schema…')}
        </button>
        {custom && (
          <button className="btn btn--ghost btn--sm" onClick={() => void restoreBundled()}>
            {t('App schema')}
          </button>
        )}
      </div>
      <div className="pn-foot">
        <button
          className={`btn btn--sm${r?.recording ? ' btn--danger' : ' btn--ghost'}`}
          disabled={!r?.recording && r?.phase !== 'streaming'}
          onClick={() => void toggleRecording()}
        >
          <Glyph name="g-record" size={14} /> {r?.recording ? t('Stop capture') : t('Record a capture')}
        </button>
        <small className="muted">{t('Every frame in a JSON file, to compare after a patch.')}</small>
      </div>
      {msg && <p className="note mono">{msg}</p>}
    </Panel>
  )
}
