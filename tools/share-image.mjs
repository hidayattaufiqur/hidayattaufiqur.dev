// node tools/share-image.mjs: photographs the built home page as the picture shown when someone shares a link.
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const server = http.createServer(async (request, response) => {
  let file = path.join('dist', decodeURIComponent(new URL(request.url, 'http://x').pathname))
  if (file.endsWith(path.sep)) file += 'index.html'
  const body = await fs.readFile(file).catch(() => null)
  response.writeHead(body ? 200 : 404, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })
await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' })
await page.addStyleTag({ content: '.keys, .filters, .years { display: none !important } .intro { padding-top: 4rem }' })
await page.waitForTimeout(500)
await sharp(await page.screenshot()).resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toFile('public/preview.jpg')
await browser.close()
server.close()
