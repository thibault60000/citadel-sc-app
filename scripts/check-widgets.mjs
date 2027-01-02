// Draws every widget at every size it must hold (src/preview/lab.tsx) and fails when something leaves its box or a
// scroll bar shows. Needs Playwright and its Chromium.
//   --skins=neon,arcade --data=live --port=1432   only a part, to run several at once
//   --only=zone,wallet                           these widgets only
//   --shots                                       keeps screenshots in .lab/
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  console.error('Playwright is missing: npm i -D playwright && npx playwright install chromium')
  process.exit(2)
}

const root = fileURLToPath(new URL('..', import.meta.url))
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const PORT = Number(arg('port') ?? 1431)
const LANGS = ['fr', 'en', 'de', 'es', 'it']
const DATA = arg('data')?.split(',') ?? ['max', 'live', 'none']
const SKINS = arg('skins')?.split(',') ?? ['glass', 'hud', 'warbird', 'brass', 'phosphor', 'neon', 'arcade', 'blueprint']
const ONLY = arg('only')
const shots = process.argv.includes('--shots')

const server = spawn(process.execPath, [`${root}node_modules/vite/bin/vite.js`, '--config', 'vite.preview.config.ts', '--port', String(PORT), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
})
const stop = () => server.kill()
process.on('exit', stop)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGPIPE']) process.on(sig, () => process.exit(130))
await new Promise((ok, ko) => {
  server.stdout.on('data', (b) => String(b).includes('ready') && ok())
  server.on('exit', (code) => ko(new Error(`vite stopped (${code})`)))
})

// Runs in the page. Compares each element with the nearest box that clips it, up to the widget's frame. Drawings that
// clip on purpose carry data-clip, and text cut with an ellipsis is fine.
function check() {
  const bad = []
  const px = 1
  const cuts = (el) => getComputedStyle(el).overflow !== 'visible'
  for (const fig of document.querySelectorAll('.lab-case')) {
    const frame = fig.querySelector('.bd-item')
    if (!frame) continue
    const name = fig.dataset.case
    const out = (r, b) => r.left < b.left - px || r.top < b.top - px || r.right > b.right + px || r.bottom > b.bottom + px
    const boxOf = (el) => {
      let a = el.parentElement
      while (a && a !== frame && !cuts(a)) a = a.parentElement
      return a ?? frame
    }
    for (const el of frame.querySelectorAll('*')) {
      if (el.closest('[data-clip]') || (el.closest('svg') !== null && el.tagName.toLowerCase() !== 'svg')) continue
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden') continue
      const r = el.getBoundingClientRect()
      if (!r.width && !r.height) continue
      const box = boxOf(el)
      if (out(r, box.getBoundingClientRect()))
        bad.push(`${name}: <${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}"> leaves .${(box.getAttribute('class') ?? '').split(' ')[0]}`)
      if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) bad.push(`${name}: scroll bar`)
      if ((st.overflowX === 'auto' || st.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) bad.push(`${name}: scroll bar`)
      if (st.textOverflow === 'ellipsis') continue
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(n)
        const tr = range.getBoundingClientRect()
        if (tr.width && out(tr, (cuts(el) ? el : box).getBoundingClientRect())) bad.push(`${name}: text "${n.textContent.trim().slice(0, 24)}" overflows`)
      }
    }
  }
  return [...new Set(bad)]
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 2400, height: 1400 } })
let failed = 0
let cases = 0
try {
  for (const skin of SKINS)
    for (const data of DATA)
      for (const lang of LANGS) {
        await page.goto(`http://localhost:${PORT}/preview.html?window=lab&lang=${lang}&data=${data}&skin=${skin}&t0=25${ONLY ? `&only=${ONLY}` : ''}`)
        await page.waitForSelector('.lab[data-ready]', { timeout: 20000 })
        await page.evaluate(() => document.fonts.ready)
        // Live data needs a moment to fill the lists.
        await page.waitForTimeout(data === 'live' ? 1500 : 400)
        const bad = await page.evaluate(check)
        cases += await page.locator('.lab-case').count()
        const tag = `${skin} · ${data} · ${lang}`
        if (bad.length) {
          failed += bad.length
          console.log(`✗ ${tag}`)
          for (const b of bad.slice(0, 40)) console.log(`   ${b}`)
          if (bad.length > 40) console.log(`   … and ${bad.length - 40} more`)
        } else console.log(`✓ ${tag}`)
        if (shots) {
          mkdirSync(`${root}/.lab`, { recursive: true })
          await page.screenshot({ path: `${root}/.lab/${skin}-${data}-${lang}.png`, fullPage: true })
        }
      }
} finally {
  await browser.close()
  server.kill()
}
console.log(failed ? `\n${failed} overflows in ${cases} cases.` : `\nNo overflow in ${cases} cases.`)
process.exit(failed ? 1 : 0)
