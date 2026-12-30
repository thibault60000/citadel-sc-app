import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { translate } from '../core/i18n'

const root = new URL('../', import.meta.url)
const messages = (lang: string) => JSON.parse(readFileSync(new URL(`core/i18n/messages/${lang}.json`, root), 'utf8')) as Record<string, string>
const slots = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort()
const fr = messages('fr')

test('every language has the same messages, with the same slots', () => {
  for (const lang of ['fr', 'de', 'es', 'it']) {
    const catalog = messages(lang)
    assert.deepEqual(Object.keys(catalog), Object.keys(fr), lang)
    for (const [key, text] of Object.entries(catalog)) assert.deepEqual(slots(text), slots(key), `${lang}: ${key}`)
  }
})

test('every text passed to t() is in the catalogs', () => {
  const missing = new Set<string>()
  for (const dir of ['src', 'core']) {
    for (const file of readdirSync(new URL(dir, root), { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file)) continue
      const code = readFileSync(new URL(`${dir}/${file.replaceAll('\\', '/')}`, root), 'utf8')
      for (const [, , quoted] of code.matchAll(/\bt\(\s*(['"])((?:(?!\1).)+)\1/g)) if (!(quoted in fr)) missing.add(quoted)
    }
  }
  assert.deepEqual([...missing], [])
})

test('slots are filled, and an unknown text stays in English', () => {
  assert.equal(translate('en', '{n} of {max}', { n: 1, max: 4 }), '1 of 4')
  assert.equal(translate('fr', 'Not translated {n}', { n: 2 }), 'Not translated 2')
})
