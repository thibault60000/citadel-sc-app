export const LANGS = ['fr', 'en', 'de', 'es', 'it'] as const
export type Lang = (typeof LANGS)[number]

export const LANG_INFO: Record<Lang, { native: string; short: string; intl: string; flag: string }> = {
  fr: { native: 'Français', short: 'FR', intl: 'fr-FR', flag: '🇫🇷' },
  en: { native: 'English', short: 'EN', intl: 'en-GB', flag: '🇬🇧' },
  de: { native: 'Deutsch', short: 'DE', intl: 'de-DE', flag: '🇩🇪' },
  es: { native: 'Español', short: 'ES', intl: 'es-ES', flag: '🇪🇸' },
  it: { native: 'Italiano', short: 'IT', intl: 'it-IT', flag: '🇮🇹' },
}

export const isLang = (x: unknown): x is Lang => typeof x === 'string' && (LANGS as readonly string[]).includes(x)
