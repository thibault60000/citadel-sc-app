// Made-up telemetry: an Avenger Titan on a 90 s loop (landed, flying, a quantum jump, landed).
//   &telemetry=live         default
//   &telemetry=connected    connected, no frames yet
//   &telemetry=unavailable  nothing listens on the port
//   &telemetry=nobuild      a build that reads the line but never starts the service
//   &telemetry=locked       no passphrase yet
//   &telemetry=rejected     an outdated passphrase
//   &telemetry=off
//   &external=1             Local Services Access set to External
import { emit } from '@tauri-apps/api/event'
import { demoActions, demoFrame, demoTrigger } from '@core/components/cockpit/demo'

type Obj = Record<string, unknown>
const q = new URLSearchParams(location.search)
const scenario = q.get('telemetry') ?? 'live'
// &t0=<s>: start this far into the loop (25: flying, 40: in a jump).
const started = Date.now() - Number(q.get('t0') ?? 0) * 1000

const GAME_PASSPHRASE = 'amber-falcon-drift'
const external = q.get('external') === '1'
const KEPT_PASSPHRASE: Partial<Record<string, string>> = { live: GAME_PASSPHRASE, rejected: 'old-stale-words' }
const FIRST_PHASE: Partial<Record<string, string>> = { live: 'streaming', connected: 'connected', off: 'disabled', locked: 'locked', rejected: 'locked' }
let passphrase = KEPT_PASSPHRASE[scenario] ?? null
let phase = FIRST_PHASE[scenario] ?? 'unavailable'
const info = () =>
  passphrase
    ? { set: true, preview: `${passphrase.slice(0, 2)}••••${passphrase.slice(-2)}`, length: passphrase.length }
    : { set: false, preview: null, length: 0 }
function detail(): string | null {
  if (phase === 'unavailable') return 'nothing listens on 127.0.0.1:2942'
  if (phase !== 'locked') return null
  return passphrase ? 'rejected' : 'missing'
}

const report = () => ({
  phase,
  detail: detail(),
  address: '127.0.0.1:2942',
  passphrase: !!passphrase,
  schema: {
    source: 'bundled',
    build: '1.2.3.35026 (13273298)',
    sections: ['header', 'vehicle', 'weapons', 'events', 'actor', 'force_feedback', 'turret', 'game'],
  },
  frames: seq,
  unknownFields: 0,
  decodeErrors: 0,
  lastFrameAt: phase === 'streaming' ? Date.now() : null,
  since: started,
  recording: null,
})
let seq = 0
const log: Obj[] = []

export function telemetryIpc(cmd: string, args: Obj): unknown {
  switch (cmd) {
    case 'telemetry_report':
      return report()
    case 'telemetry_actions':
      if (phase !== 'streaming') throw 'NOT_CONNECTED'
      return { actions: demoActions(), at: Date.now(), build: report().schema.build }
    case 'telemetry_trigger': {
      const name = String(args.name)
      const out = phase !== 'streaming' ? { ok: false, status: 'NOT_CONNECTED', message: '' } : demoTrigger(name)
      log.unshift({ at: Date.now(), name, source: 'main', ...out })
      return out
    }
    case 'telemetry_log':
      return log
    case 'telemetry_passphrase':
      return info()
    case 'telemetry_set_passphrase': {
      passphrase = typeof args.value === 'string' ? args.value.trim() : null
      if (phase === 'locked' || phase === 'streaming') {
        phase = passphrase === GAME_PASSPHRASE ? 'streaming' : 'locked'
        startTelemetry()
      }
      return info()
    }
    case 'telemetry_diagnose': {
      const ran = scenario !== 'unavailable'
      return {
        cfg: { enabled: scenario !== 'unavailable', actions: scenario === 'live', perf: scenario === 'live' },
        version: scenario === 'nobuild' ? '1.2.3.46035' : '1.2.3.22326',
        log: {
          hasLog: true,
          cfgEnabled: ran ? true : null,
          cfgActions: scenario === 'live' ? true : null,
          registered: scenario === 'live' || scenario === 'connected',
          listening: scenario === 'live' || scenario === 'connected' || phase === 'locked' ? (external ? '0.0.0.0:2942' : '127.0.0.1:2942') : null,
          external,
          component: ran,
          fileVersion: scenario === 'nobuild' ? '1.2.3.46035' : '1.2.3.22326',
          build: scenario === 'nobuild' ? '13284307' : '13260598',
        },
        schema: report().schema,
        report: report(),
      }
    }
    default:
      return null
  }
}

let running = false
export function startTelemetry() {
  void emit('telemetry-status', report())
  if (phase !== 'streaming' || running) return
  running = true
  setInterval(() => {
    const batch = Array.from({ length: 2 }, () => {
      const at = Date.now()
      return {
        at,
        frame: demoFrame(seq++, (at - started) / 1000, {
          ground: q.get('vehicle') === 'ground' || q.get('tpl') === 'ground',
          foot: q.get('vehicle') === 'foot' || q.get('tpl') === 'foot',
          loc: q.get('loc'),
        }),
      }
    })
    void emit('telemetry-frames', batch)
  }, 110)
  setInterval(() => void emit('telemetry-status', report()), 1000)
}
