export interface ScreenSizePreset {
  id: string
  group: 'monitors' | 'strips' | 'tablets' | 'portrait'
  name: string
  w: number
  h: number
}

export const SCREEN_PRESETS: ScreenSizePreset[] = [
  { id: 'fhd', group: 'monitors', name: 'Full HD 16:9', w: 1920, h: 1080 },
  { id: 'qhd', group: 'monitors', name: 'QHD 16:9', w: 2560, h: 1440 },
  { id: 'uw21', group: 'monitors', name: 'Ultrawide 21:9', w: 3440, h: 1440 },
  { id: 'hdp', group: 'monitors', name: 'HD+ window', w: 1600, h: 900 },
  { id: 'hd', group: 'monitors', name: 'Compact HD window', w: 1280, h: 720 },
  { id: 'xeneon', group: 'strips', name: 'Corsair Xeneon Edge (32:9)', w: 2560, h: 720 },
  { id: 'trofeo', group: 'strips', name: 'Trofeo Vision / USB Case (4:1)', w: 1920, h: 440 },
  { id: 'bar88', group: 'strips', name: '8.8" Bar (4:1)', w: 1920, h: 480 },
  { id: 'bar79', group: 'strips', name: '7.9" Bar (3.2:1)', w: 1280, h: 400 },
  { id: 'ipad13', group: 'tablets', name: 'iPad Pro 13" (landscape)', w: 1366, h: 1024 },
  { id: 'ipad11', group: 'tablets', name: 'iPad Air / 11" (landscape)', w: 1180, h: 820 },
  { id: 'tab10', group: 'tablets', name: '10" Tablet (16:10)', w: 1280, h: 800 },
  { id: 'mini7', group: 'tablets', name: '7" mini-screen', w: 1024, h: 600 },
  { id: 'mini5', group: 'tablets', name: '5" mini-screen', w: 800, h: 480 },
  { id: 'sq', group: 'tablets', name: 'Square MFD window', w: 1200, h: 1100 },
  { id: 'sm', group: 'tablets', name: 'Small window', w: 800, h: 600 },
  { id: 'port1080', group: 'portrait', name: 'Portrait screen 9:16', w: 1080, h: 1920 },
  { id: 'phone', group: 'portrait', name: 'Smartphone (portrait)', w: 390, h: 844 },
]

export const MAKER_ACCENTS: Record<string, string> = {
  aegs: '#6cb8c7',
  aegis: '#6cb8c7',
  anvl: '#36ffd0',
  anvil: '#36ffd0',
  argo: '#f16604',
  banu: '#ff4300',
  cnou: '#ebfafb',
  crus: '#0084dd',
  crusader: '#0084dd',
  drak: '#ff9e39',
  drake: '#ff9e39',
  espr: '#b982fb',
  esperia: '#b982fb',
  vncl: '#b982fb',
  gama: '#a56dfd',
  gatac: '#a56dfd',
  grin: '#93caa0',
  greycat: '#93caa0',
  krig: '#dddbb7',
  kruger: '#dddbb7',
  misc: '#c2a957',
  mrai: '#4488ea',
  mirai: '#4488ea',
  orig: '#77a9f4',
  origin: '#77a9f4',
  rsi: '#aba7d5',
  tmbl: '#ee4925',
  tumbril: '#ee4925',
  xian: '#2b92cc',
}

export function makerAccentOf(cls: string | null | undefined, maker: string | null | undefined): string | null {
  const code = cls?.toLowerCase().split('_')[0]
  if (code && MAKER_ACCENTS[code]) return MAKER_ACCENTS[code]
  const m = maker?.toLowerCase().split(/\s+/)[0]
  if (m && MAKER_ACCENTS[m]) return MAKER_ACCENTS[m]
  return null
}
