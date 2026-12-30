import type { Lang } from './languages'
import de from './messages/de.json'
import es from './messages/es.json'
import fr from './messages/fr.json'
import it from './messages/it.json'

export type Vars = Record<string, string | number>
export type T = (text: string, vars?: Vars) => string

// The English text is the key, so a missing translation falls back to English.
const MESSAGES: Record<Lang, Record<string, string> | null> = { en: null, fr, de, es, it }

export function translate(lang: Lang, text: string, vars: Vars = {}): string {
  const message = MESSAGES[lang]?.[text] ?? text
  return message.replace(/\{(\w+)\}/g, (slot, name: string) => (name in vars ? String(vars[name]) : slot))
}
