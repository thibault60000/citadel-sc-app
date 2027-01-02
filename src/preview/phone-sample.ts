// The PC's side of a phone, answered in the browser (?window=phone):
//   &telemetry=connected  the game is not there yet
//   &pc=off               the PC is out of reach
//   &ask=1                no key yet, the code is ABCD-2345
//   &commands=0           ship keys not allowed
//   &invite=1             a pending party invite
import { DEMO_SCHEMA, demoActions, demoFrame, demoTrigger } from '@core/components/cockpit/demo'
import { demoParty } from '@core/lib/party'
import { demoSession } from '@core/lib/session'

const q = new URLSearchParams(location.search)
const started = Date.now() - Number(q.get('t0') ?? 25) * 1000
const phase = q.get('telemetry') === 'connected' ? 'connected' : 'streaming'
const LAYOUT = 'preview.phone.layout'
let known = q.get('ask') !== '1'
let seq = 0

const party = () => ({ ...demoParty(Date.now()), ...(q.get('invite') === '1' ? { invite: { from: 'Nova_Reyes', at: Date.now() } } : {}) })
const report = () => ({
  phase,
  detail: null,
  address: '127.0.0.1:2942',
  schema: DEMO_SCHEMA,
  frames: seq,
  unknownFields: 0,
  decodeErrors: 0,
  lastFrameAt: Date.now(),
  since: started,
  recording: null,
})

const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } })
const real = window.fetch.bind(window)

function answer(path: string, body: Record<string, unknown>): Response {
  if (q.get('pc') === 'off') throw new TypeError('Failed to fetch')
  if (path === 'pair') {
    known = String(body.code).replace(/[^A-Z0-9]/g, '') === 'ABCD2345'
    return known ? json({ key: 'preview.key' }) : json({ error: 'BAD_CODE' }, 403)
  }
  if (!known) return json({ error: 'UNKNOWN_DEVICE' }, 401)
  switch (path) {
    case 'hello':
      return json({
        version: '1.1.0',
        lang: q.get('lang') ?? 'en',
        commands: q.get('commands') !== '0',
        name: 'iPhone',
        layout: JSON.parse(localStorage.getItem(LAYOUT) ?? 'null') as unknown,
      })
    case 'layout':
      localStorage.setItem(LAYOUT, JSON.stringify(body))
      return new Response(null, { status: 204 })
    case 'room':
      return new Response(null, { status: 204 })
    case 'party':
      return json(party())
    case 'session':
      return json(demoSession(Date.now()))
    case 'actions':
      return json({ actions: demoActions(), at: Date.now(), build: DEMO_SCHEMA.build, refused: [] })
    case 'trigger':
      return json(demoTrigger(String(body.name)))
    default:
      return json(null, 404)
  }
}

window.fetch = async (input, init) => {
  const m = /^\/api\/(.+)$/.exec(String(input))
  return m ? answer(m[1], init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}) : real(input, init)
}

class Stream extends EventTarget {
  static CLOSED = 2
  readyState = 1
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  private timers: ReturnType<typeof setInterval>[] = []
  constructor() {
    super()
    const send = (name: string, data: unknown) => this.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(data) }))
    setTimeout(() => {
      this.onopen?.()
      send('telemetry-status', report())
    }, 60)
    this.timers.push(setInterval(() => send('telemetry-status', report()), 1000))
    if (phase !== 'streaming') return
    this.timers.push(
      setInterval(() => {
        const at = Date.now()
        send('telemetry-frames', [{ at, frame: demoFrame(seq++, (at - started) / 1000) }])
      }, 60),
    )
  }
  close() {
    this.timers.forEach(clearInterval)
    this.readyState = 2
  }
}
window.EventSource = Stream as unknown as typeof EventSource
if (known && !location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#k=preview.key`)
