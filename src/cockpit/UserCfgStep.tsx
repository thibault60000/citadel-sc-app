import { useState } from 'react'
import { setTelemetryCfg, type Diagnosis, type TelemetryCfg } from '../telemetry'
import type { T } from '../ui'

export function UserCfgText({ t, cfg }: { t: T; cfg: Diagnosis['cfg'] | undefined }) {
  return (
    <>
      {cfg?.enabled
        ? t('Present: the game will start its telemetry at the next launch.')
        : t('Builds from before the options only start their telemetry if their user.cfg asks for it. The app writes the lines, and removes them on request.')}
      <span className="cfg-lines">
        <code className={cfg?.enabled ? 'on' : undefined}>server.game.telemetry.enabled = 1</code>
        <code className={cfg?.actions ? 'on' : undefined}>server.game.telemetry.trigger.actions.enabled = 1</code>
        <code className={cfg?.perf ? 'on' : undefined}>server.game.telemetry.debug.displayinfo = 1</code>
      </span>
      <small className="muted">{t('In order: the service, the keys (required since build 13273298), the performance (FPS, ping, server).')}</small>
    </>
  )
}

export function UserCfgButtons({
  t,
  dir,
  enabled,
  commands,
  onCheck,
  onMessage,
}: {
  t: T
  dir: string
  // The lines are already in user.cfg.
  enabled: boolean
  commands: boolean
  onCheck: () => void
  onMessage: (msg: string | null) => void
}) {
  const [busy, setBusy] = useState(false)

  const write = async (cfg: TelemetryCfg, done: string) => {
    setBusy(true)
    onMessage(null)
    try {
      await setTelemetryCfg(dir, cfg)
      onMessage(done)
    } catch (e) {
      onMessage(t('Error: {msg}', { msg: String(e) }))
    }
    setBusy(false)
    onCheck()
  }

  return (
    <span className="row">
      <button
        className="btn btn--sm"
        disabled={busy}
        onClick={() => void write({ enabled: true, actions: commands, perf: true }, t('Lines written: restart the game.'))}
      >
        {enabled ? t('Update') : t('Add the lines')}
      </button>
      {enabled && (
        <button
          className="btn btn--ghost btn--sm"
          disabled={busy}
          onClick={() => void write({ enabled: false, actions: false, perf: false }, t('Lines removed.'))}
        >
          {t('Remove')}
        </button>
      )}
    </span>
  )
}
