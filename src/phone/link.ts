// A phone has no Tauri: native calls go to the PC over HTTP and its events come back through SSE. The QR code carries
// a one-time code (#p=), traded for this device's own key. The key stays in the address (#k=) so that a home screen
// icon keeps it.
import { useSyncExternalStore } from 'react'
import { emit } from '@tauri-apps/api/event'
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'

export const PHONE = !('__TAURI_INTERNALS__' in window)

const address = new URLSearchParams(location.hash.slice(1))
// The widget to show alone, for a streaming program (see Obs.tsx).
export const OBS = PHONE ? address.get('obs') : null
export const OBS_SKIN = address.get('skin') ?? ''

const KEY = 'cit.phone.key'
const RETRY_MS = 3000

interface Hello {
  version: string
  // Null until the player picks one on the PC.
  lang: string | null
  commands: boolean
  name: string
  layout: unknown
}

export interface PhoneState {
  hello: Hello | null
  on: boolean
  // Why a pairing code is needed, if it is.
  ask: null | 'first' | 'bad' | 'removed'
}

let state: PhoneState = { hello: null, on: false, ask: null }
const watchers = new Set<() => void>()
const put = (p: Partial<PhoneState>) => {
  state = { ...state, ...p }
  watchers.forEach((f) => f())
}
export const usePhone = () =>
  useSyncExternalStore(
    (watch) => {
      watchers.add(watch)
      return () => void watchers.delete(watch)
    },
    () => state,
  )

let key = ''
let stream: EventSource | null = null
let timer: ReturnType<typeof setTimeout> | undefined

function api(path: string, body?: unknown) {
  const headers = { 'x-citadel-key': key }
  if (body === undefined) return fetch(`/api/${path}`, { headers })
  return fetch(`/api/${path}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

function keepKey(k: string) {
  key = k
  // Its address holds everything, and its key must not replace that of a phone page opened on this PC.
  if (OBS) return
  try {
    if (k) localStorage.setItem(KEY, k)
    else localStorage.removeItem(KEY)
  } catch {
    // Storage blocked (private tab): the address still has the key.
  }
  history.replaceState(null, '', `${location.pathname}${location.search}${k ? `#k=${k}` : ''}`)
}

function deviceName(): string {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  // iPadOS presents itself as a Mac, but with touch points.
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android' : 'Android (tablet)'
  if (/Windows/.test(ua)) return 'Windows'
  return /Mac/.test(ua) ? 'Mac' : 'Linux'
}

async function pair(code: string): Promise<boolean> {
  const r = await api('pair', { code, name: deviceName() })
  if (!r.ok) return false
  keepKey(((await r.json()) as { key: string }).key)
  return true
}

export async function enter(code: string): Promise<void> {
  try {
    if (await pair(code)) {
      put({ ask: null })
      await connect()
    } else put({ ask: 'bad' })
  } catch {
    put({ ask: 'bad' })
  }
}

function settle(h: Hello) {
  const settings = { ...(h.lang ? { lang: h.lang } : {}), telemetry: true, commands: h.commands, sensitive: false }
  const value = JSON.stringify(settings)
  localStorage.setItem('cit.settings', value)
  void emit('stored', { key: 'cit.settings', value, apart: false })
}

const later = () => {
  clearTimeout(timer)
  timer = setTimeout(() => void connect(), RETRY_MS)
}

async function greet(): Promise<'ok' | 'removed' | 'lost'> {
  const r = await api('hello').catch(() => null)
  if (r?.status === 401) return 'removed'
  if (!r?.ok) return 'lost'
  const hello = (await r.json()) as Hello
  settle(hello)
  put({ hello, ask: null })
  return 'ok'
}

async function connect() {
  clearTimeout(timer)
  stream?.close()
  stream = null
  const how = await greet()
  if (how === 'removed') {
    keepKey('')
    return put({ hello: null, on: false, ask: 'removed' })
  }
  if (how === 'lost') {
    put({ on: false })
    return later()
  }
  const es = new EventSource(`/api/stream?k=${encodeURIComponent(key)}`)
  stream = es
  const pass = (name: string) => es.addEventListener(name, (e) => void emit(name, JSON.parse((e as MessageEvent<string>).data)))
  ;['telemetry-status', 'telemetry-frames', 'party', 'session'].forEach(pass)
  // Sent when the language, permissions, device name or pages change on the PC.
  es.addEventListener('hello', () => void greet())
  es.onopen = () => {
    put({ on: true })
    // Catch up on what changed while the stream was down.
    for (const name of ['party', 'session'])
      void api(name)
        .then((r) => (r.ok ? r.json() : null))
        .then((p) => p && emit(name, p))
        .catch(() => {})
  }
  es.onerror = () => {
    put({ on: false })
    // EventSource retries by itself, except after a refusal.
    if (es.readyState === EventSource.CLOSED) later()
  }
}

// Lets the PC arrange the pages at this device's true size.
export const tellRoom = (w: number, h: number) => void api('room', { w: Math.round(w), h: Math.round(h) }).catch(() => {})

export const saveLayout = (layout: unknown): Promise<boolean> =>
  api('layout', layout).then(
    (r) => r.ok,
    () => false,
  )

const refusedAction = { ok: false, status: 'UNAVAILABLE', message: '' }

async function native(cmd: string, a: Record<string, unknown>): Promise<unknown> {
  switch (cmd) {
    case 'store_read':
      return {}
    case 'telemetry_actions': {
      const r = await api('actions')
      if (!r.ok) throw new Error('NOT_CONNECTED')
      return r.json()
    }
    case 'telemetry_trigger':
      return api('trigger', { name: a.name, holdMs: a.holdMs ?? null }).then(
        (r) => (r.ok ? r.json() : refusedAction),
        () => refusedAction,
      )
    case 'telemetry_log':
      return []
    case 'party_state':
      return api('party').then((r) => (r.ok ? r.json() : null))
    case 'session_state':
      return api('session').then((r) => (r.ok ? r.json() : null))
    case 'session_edit':
      return api('session', a.edit).then((r) => (r.ok ? r.json() : null))
    case 'cache_read':
      return api(`cache/${encodeURIComponent(String(a.name))}`).then((r) => (r.ok ? r.text() : null))
    // Site data comes from the PC's cached copy.
    case 'plugin:http|fetch':
      throw new Error('offline')
    default:
      return null
  }
}

export async function bootPhone() {
  mockWindows('phone')
  mockIPC((cmd, args) => native(cmd, (args ?? {}) as Record<string, unknown>), { shouldMockEvents: true })
  const q = address
  try {
    key = q.get('k') ?? (OBS ? null : localStorage.getItem(KEY)) ?? ''
  } catch {
    key = q.get('k') ?? ''
  }
  const code = q.get('p')
  const good = code ? await pair(code).catch(() => false) : false
  // A used code is fine on a device the PC already knows.
  if (!good) keepKey(key)
  if (!key) put({ ask: code ? 'bad' : 'first' })
  else void connect()
  // Phones cut the stream in the background: reconnect as soon as the page is visible.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && key && !state.on) void connect()
  })
}
