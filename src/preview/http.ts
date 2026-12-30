// The dev server's proxy adds the header the site expects from the app. Browsers cannot set the user agent, so only
// the signature headers are passed on.
import { DEMO_NAMES } from '@core/lib/gear'
import type { DesktopBundle } from '@core/lib/pack'

// Stands in for the site's bundle when it is refused for lack of an app key.
const BUNDLE: DesktopBundle = {
  version: 'preview',
  lang: 'en',
  missions: [],
  blueprints: [],
  labels: {} as DesktopBundle['labels'],
  gear: DEMO_NAMES,
  ships: [
    {
      cls: 'AEGS_Avenger_Titan',
      slug: 'aegis-avenger-titan',
      name: 'Avenger Titan',
      image: null,
      role: null,
      size: 2,
      cargo: 8,
      scm: 220,
      nav: 1200,
      holo: '/mockups/0000000000000001',
    },
  ],
}

export async function fetch(url: string | URL | Request, init?: RequestInit) {
  const r = await window.fetch(String(url).replace(/^https:\/\/www\.citadelsc\.com/, '/__site'), {
    ...init,
    headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).filter(([k]) => k.startsWith('x-citadelle-'))),
  })
  if (!/\/api\/[a-z]{2}\/desktop$/.test(String(url))) return r
  const b: DesktopBundle = r.ok ? await r.json() : BUNDLE
  const demo = BUNDLE.ships![0]
  b.gear ??= DEMO_NAMES
  b.ships = [demo, ...(b.ships ?? []).filter((x) => x.cls !== demo.cls)]
  return new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } })
}
