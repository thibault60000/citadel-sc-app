// Downloads the 3D model of every ship listed by the site into public/ships/, simplified and packed with Draco, with an
// index.json that maps lowercase class names to files. Models already there are kept.
//   VITE_CITADEL_APP_KEY   signs the request for the ship list
//   SHIPS_LIST=<file.json>   uses [{ cls, holo }] from a file instead, no key needed
//   --check                  only checks that the models are there, before an installer is built
import { createHmac } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, draco, prune, weld } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptSimplifier } from 'meshoptimizer'

const root = fileURLToPath(new URL('..', import.meta.url))
const OUT = `${root}public/ships/`
const SITE = process.env.CITADEL_SITE || 'https://www.citadelsc.com'
const VERSION = JSON.parse(readFileSync(`${root}package.json`, 'utf8')).version
const KEY = process.env.VITE_CITADEL_APP_KEY
const MAX_TRIS = 150_000
const AT_ONCE = 4
const FEWEST = 100

if (process.argv.includes('--check')) {
  const index = `${OUT}index.json`
  const n = existsSync(index) ? Object.keys(JSON.parse(readFileSync(index, 'utf8'))).length : 0
  if (n < FEWEST) {
    console.error(`public/ships/ holds ${n} ship models. Run npm run ships (with VITE_CITADEL_APP_KEY) before building the installer.`)
    process.exit(1)
  }
  console.log(`public/ships/ holds ${n} ship models`)
  // Without them the app falls back on a plain figure and plain stations, and nothing else tells.
  for (const dir of ['pilot', 'map']) {
    if (existsSync(`${root}public/${dir}/index.json`)) continue
    console.error(`public/${dir}/index.json is missing: copy the folder from the private models before building the installer.`)
    process.exit(1)
  }
  if (JSON.parse(readFileSync(`${root}public/pilot/index.json`, 'utf8')).version !== 2) {
    console.error('public/pilot/ holds the old character models, which the app no longer reads.')
    process.exit(1)
  }
  process.exit(0)
}

const HEADERS = { 'x-citadelle-app': VERSION, 'user-agent': `CitadelApp/${VERSION}` }

// Must match the app's own signature: an HMAC of the time and the path.
function signed(path) {
  if (!KEY) return HEADERS
  const time = Math.round(Date.now() / 1000)
  const sig = createHmac('sha256', KEY).update(`${time}\n${path}`).digest('hex')
  return { ...HEADERS, 'x-citadelle-time': String(time), 'x-citadelle-sig': sig }
}

async function shipList() {
  if (process.env.SHIPS_LIST) return JSON.parse(readFileSync(process.env.SHIPS_LIST, 'utf8'))
  if (!KEY) throw new Error('VITE_CITADEL_APP_KEY is missing: the site only answers signed requests')
  const path = '/api/fr/desktop'
  const r = await fetch(`${SITE}${path}`, { headers: signed(path) })
  if (!r.ok) throw new Error(`ship list: HTTP ${r.status}`)
  return (await r.json()).ships ?? []
}

const quiet = new Logger(Logger.Verbosity.WARN)
const keyOf = (holo) => holo?.match(/^\/mockups\/([0-9a-f]{16})$/)?.[1] ?? null

async function slim(io, bytes) {
  const doc = await io.readBinary(new Uint8Array(bytes))
  doc.setLogger(quiet)
  await doc.transform(weld())
  let total = 0
  const prims = doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
  for (const p of prims) total += (p.getIndices()?.getCount() ?? 0) / 3
  const ratio = Math.min(1, MAX_TRIS / Math.max(1, total))
  for (const p of prims) {
    const idx = p.getIndices()
    const pos = p.getAttribute('POSITION')
    if (!idx || !pos) continue
    if (ratio < 1) {
      const want = Math.max(3, Math.floor((idx.getCount() / 3) * ratio) * 3)
      const [kept] = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx.getArray()), pos.getArray(), 3, null, want, 1)
      idx.setArray(new Uint32Array(kept))
    }
    // The app computes its own normals; dropping them halves the file.
    p.setAttribute('NORMAL', null)
  }
  await doc.transform(prune(), dedup(), draco({ quantizePosition: 14 }))
  return { bytes: await io.writeBinary(doc), from: Math.round(total), to: Math.round(total * ratio) }
}

const ships = await shipList()
const byKey = new Map()
const index = {}
for (const s of ships) {
  const key = keyOf(s.holo)
  if (!s.cls || !key) continue
  index[s.cls.toLowerCase()] = key
  byKey.set(key, s.cls)
}
if (!byKey.size) throw new Error('No ship in the list has a 3D model (holo field)')

mkdirSync(OUT, { recursive: true })
const io = new NodeIO()
  .setLogger(quiet)
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule() })
await MeshoptSimplifier.ready

const todo = [...byKey].filter(([key]) => !existsSync(`${OUT}${key}.glb`))
const failed = []
let done = 0
async function worker() {
  for (let job = todo.shift(); job; job = todo.shift()) {
    const [key, cls] = job
    try {
      const r = await fetch(`${SITE}/mockups/${key}`, { headers: HEADERS })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const out = await slim(io, await r.arrayBuffer())
      writeFileSync(`${OUT}${key}.glb`, out.bytes)
      console.log(`✓ ${cls} · ${out.from} → ${out.to} triangles · ${(out.bytes.length / 1e6).toFixed(2)} MB (${++done})`)
    } catch (e) {
      failed.push(cls)
      console.log(`✗ ${cls} · ${e.message}`)
    }
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, worker))

// Files no ship points to any more are deleted.
const have = new Set(
  readdirSync(OUT)
    .filter((f) => f.endsWith('.glb'))
    .map((f) => f.slice(0, -4)),
)
for (const key of have) if (!byKey.has(key)) rmSync(`${OUT}${key}.glb`)
const kept = Object.fromEntries(Object.entries(index).filter(([, key]) => have.has(key) && byKey.has(key)))
writeFileSync(`${OUT}index.json`, JSON.stringify(kept))
const size = readdirSync(OUT).reduce((n, f) => n + readFileSync(`${OUT}${f}`).length, 0)
console.log(`\n${new Set(Object.values(kept)).size} models for ${Object.keys(kept).length} ships, ${(size / 1e6).toFixed(1)} MB.`)
if (failed.length) console.log(`No bundled model (the app downloads it when needed): ${failed.join(', ')}`)
