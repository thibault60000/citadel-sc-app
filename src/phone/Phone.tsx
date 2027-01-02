import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Glyph } from '@core/components/cockpit/glyphs'
import { PAGE_GLYPH, PAGE_NAME, pageScene } from '@core/components/cockpit/phone-pages'
import { SceneCanvas } from '@core/components/cockpit/Scene'
import { shortId, type Size } from '@core/components/cockpit/scenes'
import type { WCtx } from '@core/components/cockpit/widgets'
import { LANG_INFO } from '@core/i18n/languages'
import { pageFor, type PhoneLayout, type PhonePage } from '@core/lib/phone'
import type { Stage } from '@core/lib/party'
import { useHost } from '../host'
import { fmt } from '../instruments'
import { useParty } from '../party'
import { useSession } from '../session'
import { APP_NAME, useSettings, useT } from '../store'
import { useShipKeys, useTelemetry, type Phase } from '../telemetry'
import { Icon, type T } from '../ui'
import { useBundle } from '../useBundle'
import { useAwake } from './awake'
import { EnterCode } from './EnterCode'
import { tellRoom, usePhone, type PhoneState } from './link'
import { PageEditor } from './PageEditor'
import { PhoneMenu } from './PhoneMenu'
import { PAD, usePhoneLayout, useStage } from './usePhoneLayout'

const noop = () => undefined
const LAST_PAGE_KEY = 'cit.phone.page'
// Modes merely passed through do not switch the page.
const FOLLOW_MS = 1200

export function Phone() {
  const [s] = useSettings()
  const t = useT()
  const phone = usePhone()
  useEffect(() => {
    document.documentElement.lang = s.lang
    document.title = APP_NAME
  }, [s.lang])
  if (phone.ask) return <EnterCode t={t} ask={phone.ask} />
  if (!phone.hello)
    return (
      <div className="ph-word">
        <Icon name="i-logo" size={44} className="brand-mark" />
        <strong>{t('Looking for your PC…')}</strong>
        <p>{t('Start Citadel on your PC, on the same Wi-Fi as this phone.')}</p>
      </div>
    )
  return <Pages t={t} phone={phone} hello={phone.hello} />
}

function PageView({ page, skin, room, c, near }: { page: PhonePage; skin: PhoneLayout['skin']; room: Size; c: WCtx; near: boolean }) {
  const scene = useMemo(() => pageScene(page, room, skin), [page, room, skin])
  return (
    <section className="ph-page" style={{ padding: PAD }}>
      {near && <SceneCanvas c={c} scene={scene} size={room} edit={false} grid={false} sel={null} onSel={noop} onChange={noop} onRemove={noop} />}
    </section>
  )
}

function statusText(t: T, linked: boolean, phase: Phase | undefined, stage: Stage | undefined): string | null {
  if (!linked) return t('PC out of reach, trying again…')
  if (phase === 'locked') return t('The game wants its passphrase: see the PC')
  if (stage === 'menu') return t('In the main menu')
  if (stage === 'loading') return t('Loading')
  return phase && phase !== 'streaming' ? t('Waiting for the game') : null
}

function Pages({ t, phone, hello }: { t: T; phone: PhoneState; hello: NonNullable<PhoneState['hello']> }) {
  const [s] = useSettings()
  const [layout, put] = usePhoneLayout(hello.layout, phone.on)
  const { pages } = layout
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      pages.findIndex((p) => p.id === localStorage.getItem(LAST_PAGE_KEY)),
    ),
  )
  const cur = Math.min(at, pages.length - 1)
  const [editing, setEditing] = useState<false | 'arrange' | 'add'>(false)
  const [menu, setMenu] = useState(false)
  const [stage, room] = useStage()
  const strip = useRef<HTMLDivElement>(null)
  const bundle = useBundle()
  const tel = useTelemetry({ enabled: true, commands: s.commands, sensitive: false, passive: true })
  const keys = useShipKeys(tel, s.commands, false)
  const party = useParty()
  const session = useSession()
  const host = useHost()
  useAwake(layout.awake)

  useEffect(() => {
    if (!phone.on || room.w < 1 || room.h < 1) return
    const id = setTimeout(() => tellRoom(room.w, room.h), 500)
    return () => clearTimeout(id)
  }, [phone.on, room])

  // Keeps the current page in place after a rotation or an edit.
  useLayoutEffect(() => {
    const node = strip.current
    if (node) node.scrollLeft = cur * node.clientWidth
    // eslint-disable-next-line react-hooks/exhaustive-deps -- A swipe already scrolls the strip by itself.
  }, [room.w, editing, pages.length])
  useEffect(() => localStorage.setItem(LAST_PAGE_KEY, pages[cur].id), [pages, cur])

  const go = (i: number) => {
    setAt(i)
    strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: 'smooth' })
  }
  // Follows the player's activity once it has lasted a moment.
  const wanted = pageFor(tel.view)
  const follows = layout.follow && !editing && !menu
  const goTo = useRef(go)
  const following = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  goTo.current = (i) => i !== cur && go(i)
  useEffect(() => {
    if (!follows || !wanted) return
    following.current = setTimeout(() => {
      const i = pages.findIndex((p) => p.kind === wanted)
      if (i >= 0) goTo.current(i)
    }, FOLLOW_MS)
    return () => clearTimeout(following.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Closing the menu or the editor is not a change of activity.
  }, [wanted, layout.follow])
  const addPage = () => {
    put({ ...layout, pages: [...pages, { id: shortId(), kind: 'blank' }] })
    setAt(pages.length)
    setMenu(false)
    setEditing('add')
  }

  const c: WCtx = { t, f: fmt(s.lang), loc: LANG_INFO[s.lang].intl, v: tel.view, bundle, keys, commands: s.commands, tel, party, session, host }
  const status = statusText(t, phone.on, tel.report?.phase, party?.stage)

  if (editing && room.w > 0)
    return (
      <div className="ph ph--edit">
        <div ref={stage} className="ph-stage" />
        <PageEditor
          t={t}
          c={c}
          layout={layout}
          at={cur}
          room={room}
          pad={PAD}
          adding={editing === 'add'}
          onLayout={put}
          onAt={setAt}
          onDone={() => setEditing(false)}
        />
      </div>
    )

  return (
    <div className="ph">
      <div ref={stage} className="ph-stage">
        {status && (
          <p className={`ph-state${phone.on ? '' : ' is-lost'}`} role="status">
            {status}
          </p>
        )}
        <div
          ref={strip}
          className="ph-strip"
          onScroll={(e) => {
            const node = e.currentTarget
            const i = Math.round(node.scrollLeft / Math.max(1, node.clientWidth))
            if (i !== cur && i < pages.length) setAt(i)
          }}
        >
          {room.w > 0 && pages.map((p, i) => <PageView key={p.id} page={p} skin={layout.skin} room={room} c={c} near={Math.abs(i - cur) <= 1} />)}
        </div>
      </div>
      <nav className="ph-tabs" aria-label={t('Pages')}>
        <div className="ph-tabs-list">
          {pages.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-current={i === cur ? 'page' : undefined}
              onClick={() => {
                clearTimeout(following.current)
                go(i)
              }}
            >
              <Glyph name={PAGE_GLYPH[p.kind]} size={20} />
              <span>{p.name ?? t(PAGE_NAME[p.kind])}</span>
            </button>
          ))}
        </div>
        <button type="button" className="ph-more" onClick={() => setMenu(true)} aria-label={t('Menu')}>
          <Glyph name="g-mode" size={20} />
        </button>
      </nav>
      {menu && (
        <PhoneMenu
          t={t}
          hello={hello}
          layout={layout}
          commands={s.commands}
          onLayout={put}
          onClose={() => setMenu(false)}
          onEdit={() => {
            setMenu(false)
            setEditing('arrange')
          }}
          onAddPage={addPage}
        />
      )}
    </div>
  )
}
