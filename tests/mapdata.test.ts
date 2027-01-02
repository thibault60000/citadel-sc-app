import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BODIES,
  computeRoute,
  decodeMarkerCode,
  encodeMarkerCode,
  findDangersOnRoute,
  isDayAt,
  planRoutes,
  POIS,
  QT_DRIVES,
  resolveLocation,
  routeTimeSec,
  xyzToLatLon,
} from '../core/lib/mapdata'

test('resolves deepest location first (POI > moon > planet > system)', () => {
  const r1 = resolveLocation(['Stanton System', 'Crusader', 'Daymar', 'Shubin Mining SCD-1'])
  assert.equal(r1.sys, 'stanton')
  assert.equal(r1.body?.id, 'daymar')
  assert.equal(r1.poi?.id, 'shubin-scd1')

  const r2 = resolveLocation(['Stanton System', 'Crusader'])
  assert.equal(r2.body?.id, 'crusader')
  assert.equal(r2.poi, null)

  const r3 = resolveLocation(['Pyro', 'Terminus', 'Ruin Station'])
  assert.equal(r3.sys, 'pyro')
  assert.equal(r3.body?.id, 'terminus')
  assert.equal(r3.poi?.id, 'ruin-station')
})

test('day/night calculation produces opposite states on opposite sides of a planet', () => {
  const hurston = BODIES.find((b) => b.id === 'hurston')!
  const now = Date.UTC(2026, 6, 1, 12, 0, 0)
  const a = isDayAt(hurston, 0, 0, now)
  const b = isDayAt(hurston, 0, 180, now)
  assert.notEqual(a, b)
})

test('projects /showlocation XYZ meters to valid lat/lon and altitude', () => {
  const p = xyzToLatLon(0, 0, 1_000_000)
  assert.equal(Math.round(p.lat), 90)
  assert.equal(Math.round(p.altKm), 1000)
})

test('computes quantum routes within a system and across two', () => {
  const intra = computeRoute({ sys: 'stanton', x: -12.8, z: -4.2, name: 'Hurston' }, { sys: 'stanton', x: 13.5, z: -16.8, name: 'Crusader' })
  assert.equal(intra.legs.length, 2)
  assert.ok(intra.distMkm > 20 && intra.etaSec > 30)

  const inter = computeRoute({ sys: 'stanton', x: -12.8, z: -4.2, name: 'Hurston' }, { sys: 'pyro', x: 16.8, z: 15.2, name: 'Bloom' })
  assert.deepEqual(inter.legs, ['Hurston', 'Pyro Gateway', 'Bloom'])
})

test('a marker survives a round trip through its share code', () => {
  const code = encodeMarkerCode({ sys: 'stanton', body: 'hurston', lat: 14.25, lon: -22.5, name: 'Quant deposit', note: '3 rocks' })
  assert.ok(code.startsWith('CIT-MK-'))
  const dec = decodeMarkerCode(code)
  assert.ok(dec)
  assert.equal(dec.sys, 'stanton')
  assert.equal(dec.body, 'hurston')
  assert.equal(dec.name, 'Quant deposit')
  assert.equal(dec.lat, 14.25)
  assert.equal(dec.lon, -22.5)
  assert.ok(POIS.length >= 90)
})

test('plans a fast route and a quiet one that drops out of the lane', () => {
  const opts = planRoutes(['crusader', 'lorville'])
  assert.equal(opts.length, 2)
  assert.equal(opts[0].key, 'fast')
  assert.equal(opts[0].legs.length, 1)
  assert.equal(opts[1].key, 'quiet')
  assert.equal(opts[1].legs.length, 2)
  assert.ok(opts[1].legs[0].cut && opts[1].legs[0].cut.leftMkm >= 1)
  assert.equal(opts[1].legs[1].fromDrop, true)
  assert.ok(opts[1].totalMkm > opts[0].totalMkm)
})

test('jumps straight from Stanton to Nyx, and a bigger drive is faster', () => {
  const opts = planRoutes(['crusader', 'levski'])
  assert.ok(opts.length >= 1)
  const jumps = opts[0].legs.filter((l) => l.jump)
  assert.equal(jumps.length, 1)
  assert.equal(opts[0].hasPyro, false)

  const atlas = QT_DRIVES.find((d) => d.name === 'Atlas')!
  const erebos = QT_DRIVES.find((d) => d.name === 'Erebos')!
  const [long] = planRoutes(['microtech', 'terminus'])
  assert.ok(routeTimeSec(long.legs, erebos) < routeTimeSec(long.legs, atlas))
})

test('supports multi-stop routes and flags dangers on route', () => {
  const multi = planRoutes(['crusader', 'hur-l1', 'new-babbage'])
  assert.ok(multi.length >= 1)
  assert.equal(multi[0].legs.length, 2)

  const hits = findDangersOnRoute(multi[0].legs, [{ id: 'd1', kind: 'pirates', location: 'HUR-L1 Green Glade', bodyId: null }])
  assert.equal(hits.length, 1)

  const lane = planRoutes(['crusader', 'lorville'])
  const interdiction = [{ id: 'd2', kind: 'interdiction', location: 'OM-1 Crusader → Hurston', bodyId: 'hurston' }]
  assert.equal(findDangersOnRoute(lane[0].legs, interdiction).length, 1)
  assert.equal(findDangersOnRoute(lane[1].legs, interdiction).length, 0)
})
