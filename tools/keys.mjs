// node tools/keys.mjs <direction>: presses the keyboard shortcuts as a visitor would and fails on anything that does not respond.
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import * as engines from 'playwright-core'

const root = path.resolve(process.argv[2], 'dist')
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' }
const server = http.createServer(async (request, response) => {
  let file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname))
  if (file.endsWith(path.sep)) file = path.join(file, 'index.html')
  const body = await fs.readFile(file).catch(() => null)
  response.writeHead(body ? 200 : 404, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await (process.env.ENGINE ? engines[process.env.ENGINE].launch() : engines.chromium.launch({ channel: 'msedge' }))
const PROJECT = '/projects/ariadne/'
const NEXT_PROJECT = '/projects/enigma/'

async function open(at, viewport = { width: 1440, height: 900 }) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce' })).newPage()
  await page.goto(origin + at, { waitUntil: 'networkidle' })
  const settle = () => page.waitForTimeout(250)
  return {
    page,
    press: async (...keys) => { for (const key of keys) await page.keyboard.press(key); await settle() },
    go: async (keys, to) => { const arrived = page.waitForURL(url => url.pathname === to, { timeout: 4000 }); for (const key of keys) await page.keyboard.press(key); await arrived; await page.waitForLoadState('networkidle'); await settle() },
    at: () => new URL(page.url()).pathname,
    top: () => page.evaluate(() => Math.round(scrollY)),
    active: () => page.evaluate(() => [...document.querySelectorAll('.row')].findIndex(row => row.classList.contains('is-active'))),
    frame: () => page.evaluate(() => [...(document.querySelector('.thumb.is-active')?.parentElement.children ?? [])].findIndex(thumb => thumb.classList.contains('is-active'))),
    photo: () => page.evaluate(() => document.activeElement.dataset.photo),
    has: selector => page.evaluate(s => Boolean(document.querySelector(s)), selector),
    ink: () => page.evaluate(() => document.documentElement.style.getPropertyValue('--signal').trim()),
  }
}

const expect = (what, got, wanted) => { if (!(typeof wanted === 'function' ? wanted(got) : got === wanted)) throw new Error(`${what}: got ${JSON.stringify(got)}`) }

const TESTS = {
  'home: j, enter, scroll the project, backspace returns to the same row': async () => {
    const v = await open('/')
    await v.press('g', 'g'); expect('gg goes to the first row', await v.active(), 0)
    await v.press('j', 'j', 'k'); expect('jjk', await v.active(), 1)
    await v.press('k')
    await v.go(['Enter'], PROJECT)
    await v.press('j', 'j', 'j'); const down = await v.top(); expect('j scrolls a project', down, top => top > 150)
    await v.press('k'); expect('k scrolls up', await v.top(), top => top < down)
    await v.press('G'); expect('G goes down', await v.top(), top => top > 1000)
    await v.press('g', 'g'); expect('gg goes up', await v.top(), 0)
    await v.press('d'); expect('d scrolls half a page', await v.top(), top => top > 300)
    await v.go(['Backspace'], '/'); expect('back on the row left from', await v.active(), 0)
    await v.press('j'); expect('j goes on from there', await v.active(), 1)
  },
  'home: back returns to a row further down': async () => {
    const v = await open('/')
    await v.press('g', 'g', 'j', 'j', 'j')
    await v.go(['Enter'], '/projects/fno-navigator-case-study/')
    await v.go(['Backspace'], '/'); expect('row', await v.active(), 3)
  },
  'home: h and l move through the photos of a row': async () => {
    const v = await open('/')
    const first = await v.ink()
    await v.press('l'); expect('l', await v.frame(), 1)
    const second = await v.ink()
    await v.press('h'); expect('h', await v.frame(), 0)
    expect('colour follows the photo', second, ink => ink !== first)
  },
  'home: / filters, and typing j k ? does not trigger shortcuts': async () => {
    const v = await open('/')
    await v.press('/', 'j', 'k', '?'); expect('typed', await v.page.inputValue('[data-query]'), 'jk?')
    expect('help stays closed', await v.has('[data-help][open]'), false)
    await v.press('Escape'); expect('cleared', await v.page.inputValue('[data-query]'), '')
  },
  'project: h and l open the neighbours': async () => {
    const v = await open(PROJECT)
    await v.go(['l'], NEXT_PROJECT)
    await v.go(['h'], PROJECT)
  },
  'project opened directly: backspace goes to Projects': async () => {
    const v = await open(PROJECT)
    await v.go(['Backspace'], '/projects/')
  },
  'projects list: j, enter, backspace': async () => {
    const v = await open('/projects/')
    await v.press('j', 'j')
    await v.go(['Enter'], NEXT_PROJECT)
    await v.go(['Backspace'], '/projects/')
    expect('focus returns', await v.page.evaluate(() => document.activeElement.getAttribute('href')), NEXT_PROJECT)
  },
  'photography: h j k l move over the grid, the viewer opens and closes': async () => {
    const v = await open('/photography/all/')
    await v.press('j'); const start = await v.photo(); expect('first photo', start, Boolean)
    await v.press('l'); expect('l', await v.photo(), slug => slug && slug !== start)
    await v.press('h'); expect('h', await v.photo(), start)
    await v.press('j'); expect('j goes a line down', await v.photo(), slug => slug && slug !== start)
    await v.press('k'); expect('k goes back up', await v.photo(), start)
    await v.press('Enter'); expect('viewer opens', await v.has('.viewer[open]'), true)
    await v.press('l'); expect('viewer steps', await v.page.textContent('[data-position]'), text => text.startsWith('2 '))
    await v.press('?'); expect('help over the viewer', await v.has('[data-help][open]'), true)
    await v.press('Backspace'); expect('only the help closes', await v.has('.viewer[open]'), true)
    await v.press('Backspace'); expect('viewer closes', await v.has('.viewer[open]'), false)
    expect('still in the album', v.at(), '/photography/all/')
  },
  'home: photo, enter, backspace comes straight home': async () => {
    const v = await open('/')
    await v.go(['Enter'], '/photography/trip/'); expect('viewer', await v.has('.viewer[open]'), true)
    await v.go(['Backspace'], '/')
  },
  'H and L go back and forward': async () => {
    const v = await open('/about/')
    await v.go(['g', 'b'], '/blog/'); await v.go(['Shift+H'], '/about/'); await v.go(['Shift+L'], '/blog/')
  },
  'g then a letter goes to each page, ? lists the keys': async () => {
    const v = await open('/')
    for (const [letter, to] of Object.entries({ a: '/about/', b: '/blog/', p: '/projects/', f: '/photography/', h: '/' })) await v.go(['g', letter], to)
    await v.press('?'); expect('help', await v.has('[data-help][open]'), true)
    await v.press('?'); expect('help closes', await v.has('[data-help][open]'), false)
  },
  'about and poem: j scrolls': async () => {
    for (const at of ['/about/', '/posts/general/to_whom_it_may_concern/']) {
      const v = await open(at); await v.press('j', 'j'); expect(at, await v.top(), top => top > 100)
    }
  },
  'blog: l and h change the category, j and enter open a post': async () => {
    const v = await open('/blog/')
    await v.go(['l'], '/blog/general/'); await v.go(['l'], '/blog/tech/'); await v.go(['h'], '/blog/general/'); await v.go(['h'], '/blog/')
    await v.press('j'); await v.go(['Enter'], '/posts/tech/my_nixos_experience/')
  },
  'narrow window: j scrolls the home page': async () => {
    const v = await open('/', { width: 820, height: 900 }); await v.press('j', 'j'); expect('top', await v.top(), top => top > 100)
  },
}

const run = ([name, test]) => test().then(() => null, error => `${name}\n    ${error.message.split('\n')[0]}`)
// Firefox gives keyboard focus to one page at a time, so its tests cannot overlap.
const TOGETHER = process.env.ENGINE === 'firefox' ? 1 : Infinity
const waiting = Object.entries(TESTS)
const results = []
await Promise.all(Array.from({ length: Math.min(TOGETHER, waiting.length) }, async () => { while (waiting.length) results.push(await run(waiting.shift())) }))
const failed = results.filter(Boolean)
await browser.close()
server.close()
console.log(failed.length ? `${process.argv[2]}: ${failed.length} of ${Object.keys(TESTS).length} keyboard tests failed\n- ${failed.join('\n- ')}` : `${process.argv[2]}: all ${Object.keys(TESTS).length} keyboard tests passed`)
process.exit(failed.length ? 1 : 0)
