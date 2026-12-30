import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BODY_PARTS, type BodyPart } from '../core/lib/party'
import { partOfBone } from '../core/components/cockpit/holo/models'

// The body's own bones, as the file names them and as three.js does once loaded (no dot)
const glb = readFileSync(new URL('../assets/body.glb', import.meta.url))
const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { nodes: { name: string }[]; skins: { joints: number[] }[] }
const bones = json.skins[0].joints.map((i) => json.nodes[i].name)

test('every bone of the body belongs to its part, left and right apart', () => {
  const count = new Map<BodyPart, number>()
  for (const b of bones) {
    const part = partOfBone(b)
    assert.equal(partOfBone(b.replace('.', '')), part, b)
    count.set(part, (count.get(part) ?? 0) + 1)
    if (/arm|hand|f_|thumb/.test(b)) assert.equal(part, b.endsWith('.L') ? 'leftArm' : 'rightArm', b)
    if (/thigh|shin|foot|toe|heel/.test(b)) assert.equal(part, b.endsWith('.L') ? 'leftLeg' : 'rightLeg', b)
  }
  assert.deepEqual([...count.keys()].sort(), [...BODY_PARTS].sort())
  assert.equal(count.get('leftArm'), count.get('rightArm'))
  assert.equal(count.get('leftLeg'), count.get('rightLeg'))
})
