import { useState } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { channelsIn, type Channel } from '../../api'
import { mainChannel } from '../../channel'
import { useSettings } from '../../store'
import { Icon, type T } from '../../ui'
import { RepairTexts } from './RepairTexts'

export function GameSection({ t, channel, found, onFind }: { t: T; channel: Channel | null; found: Channel[] | null; onFind: () => void }) {
  const [s, setS] = useSettings()
  const [missing, setMissing] = useState(false)

  const pick = async () => {
    const dir = await open({ directory: true })
    if (typeof dir !== 'string') return
    const list = await channelsIn(dir)
    setMissing(!list.length)
    if (list.length) setS((o) => ({ ...o, channel: mainChannel(list).dir }))
  }

  return (
    <section className="panel block">
      <h2>
        <Icon name="i-download" size={18} /> {t('The game')}
      </h2>
      {channel ? (
        <>
          <code className="path">{channel.dir}</code>
          <p className={channel.has_log ? 'green small' : 'muted small'}>{channel.has_log ? t('Game found') : t('No log yet: launch the game once.')}</p>
        </>
      ) : (
        <p className="muted">{t('No install found. Pick the game folder.')}</p>
      )}
      {found && found.length > 1 && (
        <select value={s.channel} onChange={(e) => setS((o) => ({ ...o, channel: e.target.value }))}>
          {found.map((c) => (
            <option key={c.dir} value={c.dir}>
              {c.name} · {c.dir}
            </option>
          ))}
        </select>
      )}
      {missing && <p className="red small">{t('No install found. Pick the game folder.')}</p>}
      <div className="row">
        <button className="btn btn--ghost btn--sm" onClick={pick}>
          {t('Pick the folder…')}
        </button>
        <button className="btn btn--ghost btn--sm" onClick={onFind}>
          {t('Search again')}
        </button>
      </div>
      {channel && <RepairTexts t={t} dir={channel.dir} />}
      <label className="field">
        <span className="label">{t('Game on another PC')}</span>
        <input
          className="input input--mono"
          value={s.telemetryHost ?? ''}
          placeholder="192.168.1.20:2942"
          spellCheck={false}
          onChange={(e) => setS((o) => ({ ...o, telemetryHost: e.target.value.trim() || undefined }))}
        />
        <small className="muted">
          {t(
            'Empty: the game on this PC. For a game on another PC, its address and port, with “Local Services Access” on External in its options and the same passphrase.',
          )}
        </small>
        {s.telemetryHost && !/^[a-zA-Z0-9.-]+:\d{1,5}$/.test(s.telemetryHost) && <small className="pass-error">{t('Expected address: host:port')}</small>}
      </label>
    </section>
  )
}
