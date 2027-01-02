import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Glyph } from '@core/components/cockpit/glyphs'
import { THEMES } from '@core/components/cockpit/themes'
import { FAMILIES, widget, WIDGETS, type WidgetId } from '@core/components/cockpit/widgets'
import type { Skin } from '@core/lib/board'
import { usePhones } from '../phones'
import { Switch, type T } from '../ui'

export function ObsCard({ t, skin: first }: { t: T; skin: Skin }) {
  const [st, ask] = usePhones()
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [id, setId] = useState<WidgetId>('session')
  const [skin, setSkin] = useState<Skin>(first)
  const [copied, setCopied] = useState(false)
  const device = st?.devices.find((d) => d.obs)
  const on = !!device && !!st?.enabled

  const open = () =>
    void invoke<string>('obs_link')
      .then((url) => {
        setError(null)
        setLink(url)
      })
      .catch((e) => setError(String(e)))
  useEffect(() => {
    if (on && !link) open()
  }, [on, link])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])

  if (!st) return null
  const set = (want: boolean) => {
    if (want) return open()
    setLink(null)
    if (!device) return
    ask('phone_remove', { id: device.id })
    // Nothing else needs the local server.
    if (st.devices.length === 1) ask('phones_set', { enabled: false, port: st.port, commands: st.commands })
  }
  const [w, h] = widget(id).start
  const url = link && `${link}&obs=${id}&skin=${skin}`

  return (
    <>
      <div className="scrs-head">
        <p className="label">{t('Streaming')}</p>
      </div>
      <section className="scrs-card">
        <Switch
          on={on}
          onChange={set}
          label={t('Widgets in OBS')}
          hint={t('Each widget becomes a browser source with a transparent background. It only reads, and only from this PC.')}
        />
        {error && (
          <p className="note note--red" role="alert">
            {error}
          </p>
        )}
        {on && url && (
          <>
            <div className="obs-pick">
              <label className="field">
                <span className="label">{t('Widget')}</span>
                <select value={id} onChange={(e) => setId(e.target.value as WidgetId)}>
                  {FAMILIES.map(([family, name]) => (
                    <optgroup key={family} label={t(name)}>
                      {WIDGETS.filter((x) => x.family === family).map((x) => (
                        <option key={x.id} value={x.id}>
                          {t(x.name)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="label">{t('Theme')}</span>
                <select value={skin} onChange={(e) => setSkin(e.target.value as Skin)}>
                  {THEMES.map((x) => (
                    <option key={x.id} value={x.id}>
                      {t(x.name)}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn btn--sm" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}>
                <Glyph name={copied ? 'g-check' : 'g-file'} size={15} /> {copied ? t('Copied') : t('Copy the link')}
              </button>
            </div>
            <p className="muted small">
              {t('In OBS: Sources, +, Browser, then paste the link. Suggested size: {w} × {h}.', { w: w * 2, h: h * 2 })}{' '}
              {t('Keep the link to yourself: it opens your widgets.')}
            </p>
          </>
        )}
      </section>
    </>
  )
}
