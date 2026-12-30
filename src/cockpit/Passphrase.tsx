import { useEffect, useState } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import { passphraseInfo, PASSPHRASE_MAX, setPassphrase, type PassphraseError, type PassphraseInfo, type Report } from '../telemetry'
import { Tag, type State, type T } from '../ui'

// Mirrors normalize_passphrase on the Rust side, which has the final say.
function check(raw: string): [string, PassphraseError | null] {
  const p = raw
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim()
  if (!p) return [p, 'empty']
  if ([...p].length > PASSPHRASE_MAX) return [p, 'too-long']
  if (!/^[\x20-\x7e]+$/.test(p)) return [p, 'characters']
  return [p, null]
}

const ERROR: Record<PassphraseError, string> = {
  empty: 'Paste the passphrase copied in the game.',
  'too-long': 'Too long: the game takes {n} characters at most.',
  characters: "Unaccented letters, digits and signs only: the game can't receive anything else.",
}

let kept: PassphraseInfo | null = null
const followers = new Set<(i: PassphraseInfo) => void>()
const share = (i: PassphraseInfo) => {
  kept = i
  followers.forEach((f) => f(i))
}

export function usePassphrase(): PassphraseInfo | null {
  const [info, setInfo] = useState(kept)
  useEffect(() => {
    followers.add(setInfo)
    if (!kept)
      void passphraseInfo()
        .then(share)
        .catch(() => share({ set: false, preview: null, length: 0 }))
    return () => void followers.delete(setInfo)
  }, [])
  return info
}

export function verdict(info: PassphraseInfo, report: Report | null): [string, State] {
  if (!info.set) return report?.phase === 'locked' ? ['Asked for by the game', 'danger'] : ['None', 'plain']
  if (report?.phase === 'locked') return report.detail === 'rejected' ? ['Refused', 'danger'] : ['Waiting for the game', 'unsure']
  if (report?.phase === 'streaming' || report?.phase === 'connected') return ['Accepted', 'ok']
  return ['Waiting for the game', 'unsure']
}

export function PassphraseField({ t, report, autoFocus }: { t: T; report: Report | null; autoFocus?: boolean }) {
  const info = usePassphrase()
  const setInfo = share
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<PassphraseError | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (raw: string) => {
    const [clean, err] = check(raw)
    setError(err)
    if (err) return
    setBusy(true)
    try {
      setInfo(await setPassphrase(clean))
      setValue('')
      setShown(false)
      setEditing(false)
    } catch (e) {
      setError((String(e) as PassphraseError) in ERROR ? (String(e) as PassphraseError) : 'characters')
    }
    setBusy(false)
  }

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      setValue(text)
      void save(text)
    } catch {
      setError('empty')
    }
  }

  const forget = async () => {
    setBusy(true)
    setInfo((await setPassphrase(null).catch(() => info)) ?? { set: false, preview: null, length: 0 })
    setBusy(false)
  }

  if (!info) return null
  const [word, state] = verdict(info, report)
  const rejected = info.set && report?.phase === 'locked' && report.detail === 'rejected'

  if (info.set && !editing && !rejected)
    return (
      <div className="pass">
        <div className="pass-kept">
          <Glyph name="g-key" size={16} />
          <code>{info.preview}</code>
          <small className="muted">{t('{n} characters', { n: info.length })}</small>
          <Tag state={state}>{t(word)}</Tag>
        </div>
        <div className="row">
          <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => setEditing(true)}>
            {t('Change')}
          </button>
          <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => void forget()}>
            {t('Forget')}
          </button>
        </div>
      </div>
    )

  return (
    <div className="pass">
      {rejected && (
        <p className="note note--red">
          <Glyph name="g-key" size={15} />{' '}
          {t('The game refuses the kept passphrase ({p}): it was probably regenerated. Copy the new one in its options.', { p: info.preview ?? '' })}
        </p>
      )}
      <form
        className="pass-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save(value)
        }}
      >
        <span className="pass-input">
          <Glyph name="g-key" size={16} />
          <input
            className="input input--mono"
            type={shown ? 'text' : 'password'}
            value={value}
            autoFocus={autoFocus}
            autoComplete="off"
            spellCheck={false}
            maxLength={PASSPHRASE_MAX + 16}
            placeholder={t('word-word-word')}
            aria-label={t('Game passphrase')}
            onChange={(e) => {
              setValue(e.target.value)
              setError(null)
            }}
          />
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            aria-pressed={shown}
            title={shown ? t('Hide') : t('Show')}
            onClick={() => setShown((x) => !x)}
          >
            {shown ? t('Hide') : t('Show')}
          </button>
        </span>
        <span className="row">
          <button type="button" className="btn btn--sm" disabled={busy} onClick={() => void paste()}>
            {t('Paste')}
          </button>
          <button type="submit" className="btn btn--ghost btn--sm" disabled={busy || !value.trim()}>
            {t('Save')}
          </button>
          {info.set && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => (rejected ? void forget() : setEditing(false))}>
              {rejected ? t('Forget') : t('Cancel')}
            </button>
          )}
        </span>
      </form>
      {error && <p className="pass-error">{t(ERROR[error], { n: PASSPHRASE_MAX })}</p>}
      <small className="muted">
        {t('Kept on this PC only, apart from the settings: never sent to the site or to other devices. The app gives it to the game at each connection.')}
      </small>
    </div>
  )
}

// Option names and values are the game's own wording.
const OPTIONS: [string, string, string][] = [
  ['Game Telemetry', 'Enable', "The game sends what's happening: without it, nothing to read."],
  ['Game Telemetry Actions', 'Enable', "For the app's keys (gear, lights, mining…). The game won't let it fire or fly for you."],
  ['Game Telemetry Debug Info', 'Enable', 'Frames per second, GPU, video memory, ping, server: once a second.'],
  ['Game Telemetry Passphrase', 'Copy', 'Click it to copy it, then paste it here.'],
  ['New Game Telemetry Passphrase', '—', 'Making a new one disconnects the app: paste it again afterwards.'],
  ['Local Services Access', 'Local Only', 'External only for the app on another PC: your whole network could then read the game and send it actions.'],
]

export function GameOptions({ t, external }: { t: T; external?: boolean }) {
  return (
    <div className="game-opts">
      <p className="muted small">{t('In the game: Options, FOIP section, at the very bottom.')}</p>
      <ul>
        {OPTIONS.map(([name, value, why]) => (
          <li key={name} className={external && name === 'Local Services Access' ? 'is-warn' : undefined}>
            <code>{name}</code>
            <b>{external && name === 'Local Services Access' ? 'External' : t(value)}</b>
            <span>{t(why)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
