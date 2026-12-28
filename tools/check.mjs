// node tools/check.mjs . [--shots] [--only=/,/about/]   (--only limits the browser part while iterating)
// Serves dist and fails on anything a visitor would notice as broken.
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import * as engines from 'playwright-core'

const [direction, ...options] = process.argv.slice(2)
const root = path.resolve(direction, 'dist')
const shotsDir = path.resolve('shots', path.basename(direction))
const withShots = options.includes('--shots')
const axeSource = await fs.readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

const ROUTES = [
  '/', '/about/', '/blog/', '/blog/general/', '/blog/tech/', '/projects/',
  '/photography/', '/photography/all/',
  '/photography/architectural/', '/photography/moon/', '/photography/places/', '/photography/sky/',
  '/photography/trip/', '/photography/typography/', '/photography/etc/',
  '/posts/general/to_whom_it_may_concern/', '/posts/tech/fno_navigator/', '/posts/tech/http/',
  '/posts/tech/install_nixos_on_gce/', '/posts/tech/my_nixos_experience/',
  '/projects/ariadne/', '/projects/enigma/', '/projects/fno-dev-copilot-case-study/', '/projects/fno-navigator-case-study/',
  '/projects/nfo-ontology-case-study/', '/projects/photography/',
]
const FILES = ['/resume.pdf', '/rss.xml', '/robots.txt', '/sitemap-index.xml', '/resume.html', '/404.html']
const BROWSER_ROUTES = ['/', '/about/', '/blog/', '/projects/', '/photography/', '/photography/trip/', '/posts/tech/my_nixos_experience/', '/posts/general/to_whom_it_may_concern/', '/projects/fno-navigator-case-study/', '/projects/ariadne/', '/projects/enigma/', '/404.html']
const VIEWPORTS = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1100 }, desktop: { width: 1440, height: 900 } }
const PHONE_BUDGET = 1_500_000
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json' }

const problems = []
const fail = (where, what) => problems.push(`${where}: ${what}`)

async function resolveFile(pathname) {
  const file = path.join(root, decodeURIComponent(pathname))
  const stat = await fs.stat(file).catch(() => null)
  const target = stat?.isDirectory() ? path.join(file, 'index.html') : file
  return (await fs.stat(target).catch(() => null))?.isFile() ? target : null
}

const server = http.createServer(async (request, response) => {
  const file = await resolveFile(new URL(request.url, 'http://x').pathname)
  if (!file) return response.writeHead(404).end('missing')
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
  response.end(await fs.readFile(file))
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`

for (const target of [...ROUTES, ...FILES])
  if (!await resolveFile(target)) fail(target, 'missing from dist, but the live site serves it or the new site needs it')

const decode = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;|’/g, '\'').replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1')
const pageText = async route => decode((await fs.readFile(await resolveFile(route) ?? '/dev/null', 'utf8').catch(() => '')).replace(/<(script|style)[\s\S]*?<\/\1>/g, ' '))

const APPROVED_EDITS = [
  ['I was a backend engineer at Telkom Indonesia, writing', 'I spent a year at Telkom Indonesia, first in a six-month backend apprenticeship and then as an intern, writing'],
]
const aboutBody = (await fs.readFile('reference/old-about.astro', 'utf8')).split('---')[2]
const aboutText = await pageText('/about/')
for (const [, block] of aboutBody.matchAll(/<(?:p|li|dt|dd)[^>]*>([\s\S]*?)<\/(?:p|li|dt|dd)>/g)) {
  if (/TypedText|siteConfig/.test(block)) continue
  const wanted = APPROVED_EDITS.reduce((text, [before, after]) => text.replace(before, after), decode(block).trim())
  if (wanted && !aboutText.includes(wanted)) fail('/about/', `text changed or missing: "${wanted.slice(0, 90)}"`)
}

const checked = new Map()
for (const route of [...ROUTES, '/404.html']) {
  const file = await resolveFile(route)
  if (!file) continue
  const html = await fs.readFile(file, 'utf8')
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(m => m[1])
    .concat([...html.matchAll(/srcset="([^"]+)"/g)].flatMap(m => m[1].split(',').map(s => s.trim().split(' ')[0])))
  for (const ref of refs) {
    if (/^(https?:|mailto:|data:|#|\/\/)/.test(ref)) continue
    const target = new URL(ref, `http://x${route}`).pathname
    if (!checked.has(target)) checked.set(target, Boolean(await resolveFile(target)))
    if (!checked.get(target)) fail(route, `dead link ${ref}`)
  }
}

const DASH_IN_TITLE = /<(title|h[1-3])[^>]*>[^<]*(<a[^>]*>)?[^<]*—/
const cv = execFileSync('pdftotext', [path.join(root, 'resume.pdf'), '-'], { encoding: 'utf8' })
if (/(\+|\b0)\d[\d ()-]{7,}\d/.test(cv)) fail('/resume.pdf', 'shows a phone number: use the website version of the CV')

const MAX_DASHES = 2
for (const route of ROUTES) {
  const file = await resolveFile(route)
  if (!file) continue
  const html = await fs.readFile(file, 'utf8')
  if (!route.startsWith('/posts/') && DASH_IN_TITLE.test(html)) fail(route, 'long dash in a title: write "Name: what it is"')
  const text = html.replace(/^[^]*<main/, '').replace(/<(pre|script|style)[^]*?<\/\1>/g, '').replace(/<[^>]*>/g, '')
  const dashes = text.split('—').length - 1
  if (dashes > MAX_DASHES) fail(route, `${dashes} long dashes in the text, at most ${MAX_DASHES}: use a colon, comma, brackets or a new sentence`)
}

const browser = await (process.env.ENGINE ? engines[process.env.ENGINE].launch() : engines.chromium.launch({ channel: 'msedge' }))
if (withShots) await fs.mkdir(shotsDir, { recursive: true })

async function visit(route, viewportName) {
  const where = `${route} @${viewportName}`
  const context = await browser.newContext({ viewport: VIEWPORTS[viewportName], colorScheme: 'dark', deviceScaleFactor: 1, hasTouch: viewportName === 'phone' })
  const page = await context.newPage()
  let bytes = 0
  page.on('pageerror', error => fail(where, `script error: ${error.message}`))
  page.on('console', message => message.type() === 'error' && fail(where, `console: ${message.text()}`))
  page.on('request', request => !request.url().startsWith(origin) && !/^(data|blob):/.test(request.url()) && fail(where, `external request ${request.url()}`))
  page.on('response', async response => { bytes += (await response.body().catch(() => '')).length })
  try {
    await page.goto(origin + route, { waitUntil: 'networkidle', timeout: 20000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    if (viewportName === 'phone' && bytes > PHONE_BUDGET) fail(where, `loads ${(bytes / 1e6).toFixed(2)} MB before any scroll, budget is ${PHONE_BUDGET / 1e6} MB`)
    const name = `${route.replace(/^\/|\/$|\.html/g, '').replaceAll('/', '_') || 'home'}-${viewportName}`
    if (withShots) await page.screenshot({ path: path.join(shotsDir, `${name}-fold.jpg`), type: 'jpeg', quality: 80 })

    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = 0; y < height; y += VIEWPORTS[viewportName].height * 0.8) {
      await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), y)
      await page.waitForTimeout(60)
    }
    await page.waitForTimeout(300)
    const facts = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      h1: document.querySelectorAll('h1').length,
      broken: [...document.images].filter(i => i.currentSrc && i.complete && !i.naturalWidth).map(i => i.currentSrc),
    }))
    if (facts.overflow > 0) fail(where, `scrolls sideways by ${facts.overflow}px`)
    if (facts.h1 !== 1) fail(where, `${facts.h1} h1 elements, expected 1`)
    for (const src of facts.broken) fail(where, `broken image ${src}`)

    if (withShots) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: path.join(shotsDir, `${name}-full.jpg`), type: 'jpeg', quality: 70, fullPage: true })
    }
    if (viewportName !== 'tablet') {
      await page.addScriptTag({ content: axeSource })
      const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations
        .map(v => `${v.id} x${v.nodes.length}, e.g. ${v.nodes[0].target.join(' ')}`))
      for (const violation of violations) fail(where, `accessibility ${violation}`)
    }
  }
  catch (error) { fail(where, `could not check: ${error.message.split('\n')[0]}`) }
  await context.close()
}

const only = options.find(o => o.startsWith('--only='))?.slice(7).split(',')
const jobs = BROWSER_ROUTES.filter(route => !only || only.includes(route)).flatMap(route => Object.keys(VIEWPORTS).map(name => [route, name]))
await Promise.all(Array.from({ length: 2 }, async () => { while (jobs.length) await visit(...jobs.shift()) }))
await browser.close()
server.close()

console.log(problems.length ? `${problems.length} problems in ${direction}\n- ${[...new Set(problems)].join('\n- ')}` : `${direction}: ${only ? `only ${only.join(' ')} checked in the browser, passed` : 'all checks passed'}`)
process.exit(problems.length ? 1 : 0)
