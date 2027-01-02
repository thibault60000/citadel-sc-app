import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Glyph } from '@core/components/cockpit/glyphs'
import { usePhones, type Ask, type Device, type Status } from '../phones'
import { useSettings } from '../store'
import { Switch, Tag, type T } from '../ui'

const MAX = 8

export function Phones({ t, onArrange }: { t: T; onArrange: (id: string) => void }) {
  const [s, setS] = useSettings()
  const [st, ask] = usePhones()
  const [added, setAdded] = useState<string | null>(null)
  const [before, setBefore] = useState<string[] | null>(null)

  useEffect(() => {
    if (!before || !st) return
    const fresh = st.devices.find((d) => !d.obs && !before.includes(d.id))
    if (fresh) {
      setAdded(fresh.id)
      setBefore(null)
    }
  }, [st, before])

  // Leaving the page cancels a pending code.
  useEffect(() => () => void invoke('phones_pair_stop').catch(() => {}), [])

  if (!st) return null
  const devices = st.devices.filter((d) => !d.obs)
  const set = (p: Partial<Pick<Status, 'enabled' | 'port' | 'commands'>>) =>
    ask('phones_set', { enabled: st.enabled, port: st.port, commands: st.commands, ...p })
  const add = () => {
    setAdded(null)
    setBefore(devices.map((d) => d.id))
    ask('phones_pair')
  }
  const stop = () => {
    setBefore(null)
    ask('phones_pair_stop')
  }
  const allow = (v: boolean) => {
    // Nothing is sent to the game unless commands are on for the PC too.
    if (v && !s.commands) setS((o) => ({ ...o, commands: true }))
    set({ commands: v })
  }

  return (
    <>
      <div className="scrs-head">
        <p className="label">{t('Phones and tablets')}</p>
        {devices.length > 0 && (
          <span className="muted small mono">
            {devices.length} / {MAX}
          </span>
        )}
        <div className="grow" />
        {(devices.length > 0 || st.code) && (
          <button className="btn btn--sm" onClick={add} disabled={!!st.code || devices.length >= MAX}>
            + {t('Add a phone')}
          </button>
        )}
      </div>

      {st.error && (
        <p className="note note--red" role="alert">
          {t('Port {port} is already taken on this PC: {msg}', { port: st.port, msg: st.error })}
        </p>
      )}

      {st.code ? (
        <AddOne t={t} st={st} onStop={stop} />
      ) : (
        !devices.length && (
          <button className="scrs-empty" onClick={add}>
            <Glyph name="g-phone" size={40} />
            <strong>{t('Your widgets on your phone')}</strong>
            <span className="muted small">{t('Scan a QR code: nothing to install, no account, everything stays on your network.')}</span>
          </button>
        )
      )}

      {devices.length > 0 && (
        <section className="scrs-card">
          <Switch
            on={st.enabled}
            onChange={(enabled) => set({ enabled })}
            label={t('Show my widgets on these devices')}
            hint={t('Switched off, this PC no longer listens to anything on your network.')}
          />
          <Switch
            on={st.commands && s.commands}
            disabled={!st.enabled}
            onChange={allow}
            label={t('Ship keys from these devices')}
            hint={t('Landing gear, lights, power… Ejecting and other serious actions stay on the PC.')}
          />
          <ul className="phs-list">
            {devices.map((d) => (
              <Row key={d.id} t={t} d={d} lang={s.lang} fresh={added === d.id} ask={ask} onArrange={() => onArrange(d.id)} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function Row({ t, d, lang, fresh, ask, onArrange }: { t: T; d: Device; lang: string; fresh: boolean; ask: Ask; onArrange: () => void }) {
  const [drop, setDrop] = useState(false)
  const seen = new Date(d.seen).toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  return (
    <li className={d.connected ? 'is-on' : undefined}>
      <Glyph name="g-phone" size={20} />
      <input
        key={d.name}
        className="input"
        defaultValue={d.name}
        maxLength={40}
        aria-label={t('Device name')}
        onBlur={(e) => e.target.value.trim() && e.target.value !== d.name && ask('phone_rename', { id: d.id, name: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {fresh && <Tag state="ok">{t('Added')}</Tag>}
      <small>{d.connected ? t('Connected') : t('Seen {date}', { date: seen })}</small>
      <button className="btn btn--sm" onClick={onArrange}>
        <Glyph name="g-mode" size={15} /> {t('Arrange its pages')}
      </button>
      {drop ? (
        <button className="btn btn--sm bd-danger" onClick={() => ask('phone_remove', { id: d.id })}>
          {t('Remove this device?')}
        </button>
      ) : (
        <button className="btn btn--ghost btn--sm" onClick={() => setDrop(true)}>
          {t('Remove')}
        </button>
      )}
    </li>
  )
}

function AddOne({ t, st, onStop }: { t: T; st: Status; onStop: () => void }) {
  const [ip, setIp] = useState<string | null>(null)
  const at = st.addresses.find((a) => a.ip === ip) ?? st.addresses[0]
  if (!at)
    return (
      <section className="scrs-card">
        <p>{t('This PC is not on any network: plug it in or join the Wi-Fi, then try again.')}</p>
        <div className="row">
          <button className="btn btn--ghost btn--sm" onClick={onStop}>
            {t('Close')}
          </button>
        </div>
      </section>
    )
  return (
    <section className="scrs-card">
      <div className="phs-add">
        {/* An SVG generated by the Rust side. */}
        <div className="phs-qr" role="img" aria-label={t('QR code')} dangerouslySetInnerHTML={{ __html: at.qr ?? '' }} />
        <div className="phs-side">
          <ol className="phs-steps">
            <li>{t('Put your phone on the same Wi-Fi as this PC.')}</li>
            <li>{t('Open its camera and point it at the QR code.')}</li>
            <li>{t('Tap the link: your widgets open. Add the page to your home screen to find it again.')}</li>
          </ol>
          <div className="phs-by-hand">
            <p className="muted small">{t('No camera? Open this address and type the code:')}</p>
            <code>
              http://{at.ip}:{st.port}
            </code>
            <br />
            <code className="phs-code">
              {st.code!.slice(0, 4)}-{st.code!.slice(4)}
            </code>
          </div>
          {st.addresses.length > 1 && (
            <label className="field">
              <span className="label">{t('This PC’s address')}</span>
              <select value={at.ip} onChange={(e) => setIp(e.target.value)}>
                {st.addresses.map((a) => (
                  <option key={a.ip}>{a.ip}</option>
                ))}
              </select>
            </label>
          )}
          <details className="more">
            <summary>{t('Nothing opens?')}</summary>
            <ul>
              <li>{t('Windows asks once whether to allow Citadel: accept. Otherwise: Windows Security, Firewall, “Allow an app”, tick Citadel.')}</li>
              <li>{t('A “guest” Wi-Fi keeps devices apart: use the main Wi-Fi, and turn off the phone’s mobile data or VPN.')}</li>
              <li>{t('Public or shared network: avoid it, the connection is not encrypted.')}</li>
            </ul>
          </details>
          <div className="row">
            <button className="btn btn--ghost btn--sm" onClick={onStop}>
              {t('Cancel')}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
