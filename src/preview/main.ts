// The app's screens in a browser, without Tauri (npm run preview:ui). Native commands are answered here.
//   ?window=main              the hub (default)
//   ?window=overlay           the overlay (&open=1: expanded, &open=1&arrange=1: being edited)
//   ?window=display-<id>      an extra screen from &screens, panel-<id> for the USB panel
//   ?window=phone             a phone's page (see phone-sample.ts)
//   ?window=lab               every widget at every size (see lab.tsx)
//   &state=fresh              first launch, no game folder (default: playing)
//   &lang=en|fr|de|es|it      default: en
//   &tab=screens|search|settings   first tab of the hub; for the overlay, the id of a default tab
//   &setup=1                  onboarding not done yet (with &telemetry=locked: the passphrase step)
//   &telemetry=…              state of the game link (see telemetry-sample.ts)
//   &stage=menu|loading|off   where the player is (default: playing)
//   &alone=1                  not in a group
//   &phones=1                 two paired devices on the hub (see phones-hub.ts)
//   &commands=0 &sensitive=1 &social=0   settings
//   &tpl=<template>           a single overlay layout, with &skin, &ground, &margin, &borderless=1, &notitles=1,
//                             &nobtns=1, &nofx=1, &textScale, &numScale, &makerAccent=1
//   &room=2560x720            size of the overlay's screen (default: 1920x1080)
//   &screens={json}           the screens, overlay first
//   &saves={json}             saved layouts
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { defaultTabsFor, templateFor, type Template } from '@core/components/cockpit/scenes'
import { demoParty, type Stage } from '@core/lib/party'
import { demoSession } from '@core/lib/session'
import { lookFor, OVERLAY_ID } from '@core/lib/scene'
import { LAYOUT_VERSION } from '../settings-migration'
import { phonesIpc } from './phones-hub'
import { startTelemetry, telemetryIpc } from './telemetry-sample'

const q = new URLSearchParams(location.search)
const win = q.get('window') ?? 'main'
const playing = (q.get('state') ?? 'playing') === 'playing'
const lang = q.get('lang') ?? 'en'
const dir = 'C:\\Program Files\\Roberts Space Industries\\StarCitizen\\LIVE'
const channel = {
  dir,
  name: 'LIVE',
  has_log: true,
  version: '1.2.3.22326',
}

const [w, h] = (q.get('room') ?? '1920x1080').split('x').map(Number)
const ROOM = { w, h }
const GROUND = { ground: 'solid', color: '#040910', color2: '#091826', margin: 0 }

function overlayWith(layout: Record<string, unknown>, look: Record<string, unknown> = {}) {
  return [{ id: OVERLAY_ID, kind: 'overlay', monitor: null, ...ROOM, shown: true, look: { ...lookFor('overlay'), ...GROUND, ...look }, ...layout }]
}

function templateScreens(template: Template) {
  const skin = q.get('skin')
  const scene = { ...templateFor(template, ROOM), ...(skin ? { skin } : {}) }
  return overlayWith(
    { scene, tabs: [{ id: 'preview', name: 'Preview', scene }], activeTab: 'preview' },
    {
      ground: q.get('ground') ?? 'solid',
      margin: Number(q.get('margin') ?? 0),
      borderless: q.get('borderless') === '1',
      hideTitles: q.get('notitles') === '1',
      hideButtons: q.get('nobtns') === '1',
      reduceFx: q.get('nofx') === '1',
      textScale: Number(q.get('textScale') ?? 100),
      numScale: Number(q.get('numScale') ?? 100),
      makerAccent: q.get('makerAccent') === '1',
    },
  )
}

function defaultScreens() {
  const tabs = defaultTabsFor(ROOM)
  const active = tabs.find((x) => x.id === q.get('tab')) ?? tabs[0]
  return overlayWith({ scene: active.scene, tabs, activeTab: active.id })
}

function previewScreens(): unknown {
  const custom = q.get('screens')
  if (custom) return JSON.parse(custom)
  const template = q.get('tpl') as Template | null
  return template ? templateScreens(template) : defaultScreens()
}

const saves = q.get('saves')
const settings = playing
  ? {
      lang,
      channel: dir,
      layoutVersion: LAYOUT_VERSION,
      telemetry: q.get('telemetry') !== 'off',
      commands: q.get('commands') !== '0',
      sensitive: q.get('sensitive') === '1',
      keybinds: true,
      social: q.get('social') !== '0',
      onboarded: q.get('setup') !== '1',
      screens: previewScreens(),
      ...(saves ? { sceneSaves: JSON.parse(saves) as unknown } : {}),
    }
  : { lang }

// A phone has no native side at all, not even a mocked one.
if (win === 'phone') await import('./phone-sample')
else mockWindows(win)
if (win !== 'phone')
  mockIPC(
    (cmd, args) => {
      if (cmd.startsWith('phone')) return phonesIpc(cmd, (args ?? {}) as Record<string, unknown>)
      if (cmd.startsWith('telemetry_')) return telemetryIpc(cmd, (args ?? {}) as Record<string, unknown>)
      switch (cmd) {
        case 'store_read':
          return { 'cit.settings': JSON.stringify(settings) }
        case 'detect_game':
        case 'channels_in':
          return playing ? [channel] : []
        case 'channel_info':
          return channel
        case 'repair_texts':
          return { folders: ['french_(france)'], cfg: true }
        case 'monitors':
          return [
            { n: 1, name: '\\\\.\\DISPLAY1', w: 1920, h: 1080, primary: true },
            { n: 2, name: 'XENEON EDGE', w: 2560, h: 720, primary: false },
            { n: 3, name: 'Trofeo Vision (USB)', w: 1920, h: 440, primary: false, usb: true },
          ]
        case 'panel_status':
          return { state: 'live', detail: '', w: 1920, h: 440, turned: false, fps: 20 }
        case 'party_state':
          return {
            ...demoParty(Date.now()),
            stage: (q.get('stage') ?? 'playing') as Stage,
            ...(q.get('alone') === '1' ? { grouped: false, since: null, near: 0, invitedBy: null, crew: [], seen: [] } : {}),
          }
        case 'session_state':
        case 'session_edit':
          return demoSession(Date.now())
        case 'obs_link':
          return 'http://127.0.0.1:2946/#k=demo.key'
        case 'keys_configure':
        case 'window_hide_capture':
          return null
        case 'cockpit_lock':
          return true
        case 'keys_press':
          return { ok: true, code: 'ok', message: `Demo: ${String((args as Record<string, unknown>)?.action ?? '')}` }
        case 'keys_showlocation':
          return { ok: true, code: 'ok', message: 'Demo: position read' }
        case 'parse_coords':
          return [12894512, -440219, 8912]
        case 'overlay_state':
          return q.get('open') === '1'
        case 'hotkey_active':
          return true
        case 'plugin:app|version':
          return '1.4.0'
        case 'plugin:autostart|is_enabled':
          return false
        default:
          return null
      }
    },
    { shouldMockEvents: true },
  )

await (win === 'lab' ? import('./lab') : import('../main'))
if (playing && win !== 'phone') startTelemetry()
if (q.get('arrange') === '1') setTimeout(() => void import('@tauri-apps/api/event').then((e) => e.emit('screen-edit')), 400)
