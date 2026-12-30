import { useState } from 'react'
import { Icon, type T } from '../ui'
import { enter, type PhoneState } from './link'

export function EnterCode({ t, ask }: { t: T; ask: NonNullable<PhoneState['ask']> }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="ph-word"
      onSubmit={(e) => {
        e.preventDefault()
        setBusy(true)
        void enter(code).then(() => setBusy(false))
      }}
    >
      <Icon name="i-logo" size={44} className="brand-mark" />
      <strong>{t(ask === 'removed' ? 'This device was removed on the PC' : 'Link this phone to your PC')}</strong>
      <p>{t('On the PC: Screens page, “Add a phone”. Scan the QR code, or type the code here.')}</p>
      <input
        className="input input--mono ph-code"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="ABCD-2345"
        aria-label={t('Code')}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={12}
      />
      {ask === 'bad' && (
        <p className="red" role="alert">
          {t('Code refused: it works once, for ten minutes. Ask the PC for a new one.')}
        </p>
      )}
      <button className="btn" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length < 8}>
        {t('Pair')}
      </button>
    </form>
  )
}
