// Requests go through Tauri's HTTP plugin: the WebView's own fetch is bound by CORS.
import { invoke } from '@tauri-apps/api/core'
import { fetch } from '@tauri-apps/plugin-http'
import type { Lang } from '@core/i18n/languages'
import { sized } from '@core/lib/images/key'
import type { DesktopBundle, QuickSheet } from '@core/lib/pack'
import { APP_HEADER, appSignature, canonical, SIG_HEADER, TIME_HEADER } from '@core/lib/sign'
import { cacheGet, cacheSet } from './store'

// Wire format: [kind, title, sub, href, image, keywords, weight]
type Entry = [string, string, string, string, string | null, string, number]

declare const __APP_VERSION__: string

const SITE_HEADERS = { [APP_HEADER]: __APP_VERSION__, 'user-agent': `CitadelleApp/${__APP_VERSION__}` }
// Set at build time and never committed. Without it the app serves the sample bundle.
const APP_KEY: string | undefined = import.meta.env.VITE_CITADELLE_APP_KEY
// Seconds between this computer's clock and the site's.
let skew = 0

// Signatures carry a timestamp, so a wrong local clock gets a 403: adopt the site's date and retry once.
async function signedFetch(address: string): Promise<Response> {
  const url = new URL(address)
  const ask = async () => {
    const headers: Record<string, string> = { ...SITE_HEADERS }
    if (APP_KEY) {
      const time = Math.round(Date.now() / 1000) + skew
      headers[TIME_HEADER] = String(time)
      headers[SIG_HEADER] = await appSignature(APP_KEY, time, canonical(url.pathname, url.searchParams))
    }
    return fetch(address, { headers })
  }
  const r = await ask()
  const date = Date.parse(r.headers.get('date') ?? '')
  const gap = Number.isNaN(date) ? 0 : Math.round((date - Date.now()) / 1000)
  if (r.status !== 403 || !APP_KEY || Math.abs(gap - skew) < 60) return r
  skew = gap
  return ask()
}

function assertOk(r: Response): Response {
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r
}

const memory = new Map<string, DesktopBundle>()

export async function loadBundle(site: string, lang: Lang, fresh = false): Promise<DesktopBundle> {
  const key = `${site}|${lang}`
  if (!fresh && memory.has(key)) return memory.get(key)!
  if (!APP_KEY) {
    const sample = { ...((await import('./sample/bundle.json')).default as unknown as DesktopBundle), lang }
    memory.set(key, sample)
    // Phones read the bundle from this cache.
    cacheSet(`bundle.${lang}`, sample)
    return sample
  }
  try {
    const r = assertOk(await signedFetch(`${site}/api/${lang}/desktop`))
    const bundle = (await r.json()) as DesktopBundle
    memory.set(key, bundle)
    cacheSet(`bundle.${lang}`, bundle)
    return bundle
  } catch (e) {
    const kept = await cacheGet<DesktopBundle>(`bundle.${lang}`)
    if (kept) {
      memory.set(key, kept)
      return kept
    }
    throw e
  }
}

export const siteUrl = (site: string, lang: Lang, href: string) => `${site}${lang === 'fr' ? '' : `/${lang}`}${href}`

export interface SearchHit {
  kind: string
  title: string
  sub: string
  href: string
  // Path on the site (/img/…)
  image: string | null
}

export type SearchCat = 'ships' | 'gear' | 'map' | 'eco' | 'craft' | 'jobs'

interface SearchResult {
  hits: SearchHit[]
  counts: Partial<Record<string, number>>
}

export async function siteSearch(site: string, lang: Lang, q: string, cat?: SearchCat | null): Promise<SearchResult> {
  const r = assertOk(await signedFetch(`${site}/api/${lang}/search?q=${encodeURIComponent(q)}${cat ? `&t=${cat}` : ''}`))
  const data = (await r.json()) as { hits: { e: Entry }[]; counts: [string, number][] }
  return {
    hits: data.hits
      .filter(({ e }) => !['page', 'guide', 'event'].includes(e[0]))
      .map(({ e }) => ({ kind: e[0], title: e[1], sub: e[2], href: e[3], image: e[4] })),
    counts: Object.fromEntries(data.counts),
  }
}

export type { QuickSheet }

const sheets = new Map<string, Promise<QuickSheet | null>>()

// Resolves to null when the page has no quick sheet.
export function quickSheet(site: string, lang: Lang, href: string): Promise<QuickSheet | null> {
  const key = `${site}|${lang}|${href}`
  if (!sheets.has(key))
    sheets.set(
      key,
      signedFetch(`${site}/api/${lang}/desktop/info?href=${encodeURIComponent(href)}`)
        .then((r) => (r.ok ? (r.json() as Promise<QuickSheet>) : null))
        .catch(() => {
          sheets.delete(key)
          return null
        }),
    )
  return sheets.get(key)!
}

export async function latestApp(site: string, linux: boolean): Promise<string | null> {
  const r = await fetch(`${site}/api/fr/desktop/latest`, { headers: SITE_HEADERS })
  if (!r.ok) return null
  const v = (await r.json()) as { windows: string | null; linux: string | null }
  return linux ? v.linux : v.windows
}

// The site blocks image hotlinking, so pictures are fetched here and shown as blob URLs.
const pictures = new Map<string, Promise<string | null>>()
let running = 0
const queue: (() => void)[] = []

async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= 6) await new Promise<void>((go) => queue.push(go))
  running += 1
  try {
    return await job()
  } finally {
    running -= 1
    queue.shift()?.()
  }
}

export function sitePicture(site: string, key: string, px: number): Promise<string | null> {
  const url = `${site}${sized(key, px)}`
  if (!pictures.has(url))
    pictures.set(
      url,
      slot(async () => {
        const r = assertOk(await fetch(url, { headers: SITE_HEADERS }))
        return URL.createObjectURL(await r.blob())
      }).catch(() => {
        pictures.delete(url)
        return null
      }),
    )
  return pictures.get(url)!
}

export async function siteBytes(site: string, path: string): Promise<ArrayBuffer> {
  const r = assertOk(await fetch(`${site}${path}`, { headers: SITE_HEADERS }))
  return r.arrayBuffer()
}

export async function siteSocial<T>(site: string, payload: Record<string, unknown>): Promise<T | null> {
  try {
    const r = await fetch(`${site.replace(/\/$/, '')}/api/social`, {
      method: 'POST',
      headers: { ...SITE_HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!r.ok) return null
    return (await r.json()) as T
  } catch {
    return null
  }
}

export interface Channel {
  dir: string
  name: string
  has_log: boolean
  // From Game.log, null before the first launch.
  version: string | null
}

export const mainChannel = (list: Channel[]) => list.find((c) => c.name === 'LIVE') ?? list[0]

export const detectGame = () => invoke<Channel[]>('detect_game')
export const channelsIn = (dir: string) => invoke<Channel[]>('channels_in', { dir })
export const channelInfo = (dir: string) => invoke<Channel>('channel_info', { dir })

// Puts the game back on its own texts. Each global.ini is moved to <channel>/citadelle-backup, not deleted.
interface Repaired {
  folders: string[]
  cfg: boolean
}
export const repairTexts = (dir: string) => invoke<Repaired>('repair_texts', { dir })
