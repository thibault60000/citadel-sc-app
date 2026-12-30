import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isFree, settle, templateFor } from '../core/components/cockpit/scenes'
import { whenOf } from '../core/components/cockpit/widgets'
import { innerOf, lookFor } from '../core/lib/scene'

test('the case panel’s layout holds whole on both Trofeo sizes, without keys', () => {
  for (const h of [440, 462]) {
    const room = innerOf({ w: 1920, h, look: lookFor('display') })
    const s = templateFor('cockpit', room)
    assert.equal(s.items.length, 17)
    assert.equal(settle(s, room), s)
    for (const it of s.items) assert.ok(isFree(s.items, it, whenOf(it), it.key), it.id)
    assert.ok(!s.items.some((x) => x.id === 'keys'))
  }
})
