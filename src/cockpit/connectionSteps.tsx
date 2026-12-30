import type { ReactNode } from 'react'
import type { Channel } from '../api'
import type { Fmt, StepState } from '../instruments'
import type { Settings } from '../store'
import type { Diagnosis, Phase, Telemetry } from '../telemetry'
import type { T } from '../ui'
import { GameOptions, PassphraseField } from './Passphrase'
import { UserCfgButtons, UserCfgText } from './UserCfgStep'

const DEFAULT_ADDRESS = '127.0.0.1:2942'
const OPEN_PHASES: Phase[] = ['connecting', 'connected', 'streaming', 'incompatible-schema', 'locked']

interface ConnectionStep {
  state: StepState
  title: string
  text?: ReactNode
  action?: ReactNode
}

interface Context {
  t: T
  f: Fmt
  tel: Telemetry
  phase: Phase
  diag: Diagnosis | null
  channel: Channel | null
  settings: Settings
  onCheck: () => void
  onEnable: () => void
  onMessage: (msg: string | null) => void
}

export function connectionSteps(ctx: Context): ConnectionStep[] {
  const { t, tel, phase, diag, channel, settings, onEnable } = ctx
  const log = diag?.log
  const portOpen = OPEN_PHASES.includes(phase)
  // Once the game answers, user.cfg and its trace in Game.log no longer matter.
  const answers = portOpen && phase !== 'connecting'
  const serviceUp = !!(log?.registered || log?.listening)

  return [
    {
      state: settings.telemetry ? 'ok' : 'ko',
      title: t('Telemetry is on in the app'),
      action: !settings.telemetry && (
        <button className="btn btn--sm" onClick={onEnable}>
          {t('Turn on')}
        </button>
      ),
    },
    {
      state: channel ? 'ok' : 'ko',
      title: t('The game folder'),
      text: channel ? channel.dir : t('Pick the game folder above.'),
    },
    {
      state: answers || serviceUp ? 'ok' : 'todo',
      title: t("The game's options"),
      text: <GameOptions t={t} external={log?.external} />,
    },
    userCfgStep(ctx, answers),
    gameLogStep(ctx, answers),
    serviceStep(ctx, answers || serviceUp),
    {
      state: portState(portOpen, phase),
      title: t('Port {addr} answers', { addr: tel.report?.address ?? DEFAULT_ADDRESS }),
      text: portOpen ? undefined : t('The app checks it every few seconds, without pushing.'),
    },
    ...(log?.external || settings.telemetryHost ? [networkStep(ctx)] : []),
    passphraseStep(ctx),
    dataStep(ctx),
  ]
}

function portState(open: boolean, phase: Phase): StepState {
  if (open) return 'ok'
  return phase === 'checking' ? 'wait' : 'ko'
}

function userCfgStep({ t, diag, channel, settings, onCheck, onMessage }: Context, answers: boolean): ConnectionStep {
  const cfg = diag?.cfg
  let state: StepState = 'todo'
  if (!channel || (answers && !cfg?.enabled)) state = 'skip'
  else if (cfg?.enabled && (cfg.actions || !settings.commands)) state = 'ok'
  return {
    state,
    title: t('Or the user.cfg lines (builds without these options)'),
    text: <UserCfgText t={t} cfg={cfg} />,
    action: channel && <UserCfgButtons t={t} dir={channel.dir} enabled={!!cfg?.enabled} commands={settings.commands} onCheck={onCheck} onMessage={onMessage} />,
  }
}

function gameLogStep({ t, diag, settings }: Context, answers: boolean): ConnectionStep {
  const title = t('The game read the line')
  const log = diag?.log
  const skipped = answers && !log?.cfgEnabled
  if (!log?.hasLog) return { state: skipped ? 'skip' : 'todo', title, text: t('No Game.log yet: launch the game.') }
  if (log.cfgEnabled) {
    const keysMissing = settings.commands && log.cfgActions === null && diag?.cfg?.actions
    return {
      state: 'ok',
      title,
      text: keysMissing ? t('The Game.log confirms the telemetry, not the keys yet: restart the game.') : t('The last session’s Game.log confirms it.'),
    }
  }
  const state = log.cfgEnabled === false ? 'ko' : 'todo'
  return { state: skipped ? 'skip' : state, title, text: t('Not in the last session’s Game.log: restart the game after adding the line.') }
}

function serviceStep({ t, diag }: Context, up: boolean): ConnectionStep {
  const log = diag?.log
  let state: StepState = 'ko'
  if (up) state = 'ok'
  else if (!log?.hasLog || !log.cfgEnabled) state = 'todo'

  let text = t('The Game.log doesn’t mention the service yet.')
  if (log?.registered || log?.listening) text = t('Service registered, listening on {addr}.', { addr: log.listening ?? DEFAULT_ADDRESS })
  else if (log?.component)
    text = t('The game reads the line but has not started its service. Nothing to do on your side: the app will connect by itself as soon as it answers.')
  return { state, title: t('The game starts its service'), text }
}

function networkStep({ t, settings }: Context): ConnectionStep {
  return {
    state: 'wait',
    title: t('Network access: External'),
    text: settings.telemetryHost
      ? t('The app reads the game on another PC ({addr}): the passphrase crosses your local network in clear text. Keep it to a network you trust.', {
          addr: settings.telemetryHost,
        })
      : t(
          'The game accepts any PC on your network: each can read your session and send it actions with the passphrase. If the app runs on this PC, set it back to “Local Only”.',
        ),
  }
}

function passphraseStep({ t, tel, phase }: Context): ConnectionStep {
  const { report } = tel
  let state: StepState = 'todo'
  let text = t("Copied from the game's options, kept by the app for next time.")
  if (phase === 'locked') {
    state = 'ko'
    text =
      report?.detail === 'rejected'
        ? t('Refused: it changed in the game. Copy the new one.')
        : t('The game asks for it: copy it in its options (Game Telemetry Passphrase).')
  } else if (phase === 'streaming' || phase === 'connected') {
    state = report?.passphrase ? 'ok' : 'skip'
    text = report?.passphrase ? t('Accepted by the game.') : t("This build doesn't ask for it.")
  }
  return {
    state,
    title: t('The passphrase'),
    text: (
      <>
        {text}
        <PassphraseField t={t} report={report} />
      </>
    ),
  }
}

function dataStep({ t, f, tel, phase }: Context): ConnectionStep {
  const title = t('Data is coming in')
  if (phase === 'connected') return { state: 'wait', title, text: t('Connected: the stream starts when your character spawns.') }
  if (phase !== 'streaming') return { state: 'todo', title }
  const { game } = tel.view
  return {
    state: 'ok',
    title,
    text:
      game && !game.perf
        ? t("{n} frames/s. No performance data: turn on “Game Telemetry Debug Info” in the game's options.", { n: f.num(tel.rate) })
        : t('{n} frames/s', { n: f.num(tel.rate) }),
  }
}
