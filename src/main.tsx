import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { IconSprite } from '@core/components/icon-sprite'
import { GlyphSprite } from '@core/components/cockpit/glyphs'
import { OVERLAY_ID } from '@core/lib/scene'
import { Identify } from './screen/Identify'
import { ScreenWindow } from './screen/ScreenWindow'
import { bootPhone, OBS, OBS_SKIN, PHONE } from './phone/link'
import { Obs } from './phone/Obs'
import { Phone } from './phone/Phone'
import { Hub } from './screens/Hub'
import { translate } from '@core/i18n'
import { hydrate, readSettings } from './store'
import './fonts.css'
import './styles/index.css'

// Phones and tablets have no native side: their calls go to the PC.
if (PHONE) await bootPhone()

// Every window loads this page and is told apart by its label.
const label = (() => {
  try {
    return getCurrentWebviewWindow().label
  } catch {
    return 'main'
  }
})()
const display = label.startsWith('display-')
const panel = label.startsWith('panel-')
const identify = label.startsWith('identify-')

function bodyClass(): string {
  if (OBS) return 'is-obs'
  if (PHONE) return 'is-phone'
  if (label === OVERLAY_ID) return 'is-overlay'
  if (display || panel) return 'is-display'
  return identify ? 'is-identify' : 'is-hub'
}
document.body.classList.add(bodyClass())

function Root() {
  if (OBS) return <Obs widget={OBS} skin={OBS_SKIN} />
  if (PHONE) return <Phone />
  if (label === OVERLAY_ID) return <ScreenWindow id={OVERLAY_ID} />
  if (display) return <ScreenWindow id={label.slice('display-'.length)} />
  if (panel) return <ScreenWindow id={label.slice('panel-'.length)} panel />
  if (identify) return <Identify n={Number(label.slice('identify-'.length)) || 0} />
  return <Hub />
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(error)
  }
  render() {
    if (!this.state.failed) return this.props.children
    const lang = readSettings().lang
    return (
      <div className="guard">
        <strong>{translate(lang, 'Something went wrong on this screen.')}</strong>
        <button className="btn btn--sm" onClick={() => location.reload()}>
          {translate(lang, 'Reload')}
        </button>
      </div>
    )
  }
}

// Settings must be loaded before the first render reads them.
await hydrate()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <IconSprite />
    <GlyphSprite />
    <Guard>
      <Root />
    </Guard>
  </StrictMode>,
)
