import { LANG_INFO, type Lang } from '../../i18n/languages'
export type { T, Vars } from '../../i18n'

export function fmt(lang: Lang) {
  const intl = LANG_INFO[lang].intl
  const cache = new Map<number, Intl.NumberFormat>()
  const nf = (digits: number) => {
    if (!cache.has(digits)) cache.set(digits, new Intl.NumberFormat(intl, { maximumFractionDigits: digits, minimumFractionDigits: 0 }))
    return cache.get(digits)!
  }
  const num = (n: number, digits = 0) => nf(digits).format(Math.abs(n) < 1e-6 ? 0 : n)
  return {
    num,
    pct: (ratio: number) => `${num(Math.round(ratio * 100))} %`,
    // Metres below 10 km, then km, Mm and Gm.
    dist: (m: number): [string, string] => {
      const size = Math.abs(m)
      if (size >= 1e9) return [num(m / 1e9, 1), 'Gm']
      if (size >= 1e6) return [num(m / 1e6, 1), 'Mm']
      if (size >= 1e4) return [num(m / 1e3, 1), 'km']
      return [num(m), 'm']
    },
    dur: (s: number) => {
      const t = Math.max(0, Math.round(s))
      const h = Math.floor(t / 3600)
      const m = Math.floor((t % 3600) / 60)
      const sec = String(t % 60).padStart(2, '0')
      return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
    },
    clock: (ms: number) => new Date(ms).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  }
}
export type Fmt = ReturnType<typeof fmt>
