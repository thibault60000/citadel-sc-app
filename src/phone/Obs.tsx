// One widget on a transparent page, for the browser source of a streaming program.
//   #k=<key>&obs=<widget>&skin=<theme>
import { useEffect, useMemo, useState } from 'react'
import { SceneCanvas } from '@core/components/cockpit/Scene'
import { isWidget, type WCtx } from '@core/components/cockpit/widgets'
import { LANG_INFO } from '@core/i18n/languages'
import { SKINS, type Skin } from '@core/lib/board'
import type { Scene } from '@core/lib/scene'
import { useHost } from '../host'
import { fmt } from '../instruments'
import { useParty } from '../party'
import { useSession } from '../session'
import { useSettings, useT } from '../store'
import { useShipKeys, useTelemetry } from '../telemetry'
import { useBundle } from '../useBundle'
import { usePhone } from './link'

const noop = () => undefined
const isSkin = (s: string): s is Skin => (SKINS as readonly string[]).includes(s)

export function Obs({ widget, skin }: { widget: string; skin: string }) {
  const [s] = useSettings()
  const t = useT()
  const { hello } = usePhone()
  const bundle = useBundle()
  const tel = useTelemetry({ enabled: true, commands: false, sensitive: false, passive: true })
  const keys = useShipKeys(tel, false, false)
  const party = useParty()
  const session = useSession()
  const host = useHost()
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const scene = useMemo<Scene>(
    () => ({ cols: 8, rows: 6, gap: 0, skin: isSkin(skin) ? skin : 'glass', items: [{ key: 'obs', id: widget, x: 0, y: 0, w: 8, h: 6, when: 'always' }] }),
    [widget, skin],
  )
  // Nothing at all rather than an error on the stream.
  if (!hello || !isWidget(widget)) return null
  const c: WCtx = { t, f: fmt(s.lang), loc: LANG_INFO[s.lang].intl, v: tel.view, bundle, keys, commands: false, tel, party, session, host }
  return <SceneCanvas c={c} scene={scene} size={size} edit={false} grid={false} sel={null} onSel={noop} onChange={noop} onRemove={noop} />
}
