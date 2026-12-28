import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const TEXT = /\.(html|css|js|json|xml|txt)$/
const PHOTO = /^(photos|thumbs)[\\/].+\.webp$/

export async function verify(dist, { photos, secrets = [] }) {
  const files = (await fs.readdir(dist, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile())
    .map(entry => path.relative(dist, path.join(entry.parentPath, entry.name)))
  const served = new Set(files.map(file => `/${file.replaceAll('\\', '/')}`))
  const isServed = pathname => served.has(pathname) || served.has(`${pathname.replace(/\/$/, '')}/index.html`)
  const problems = []

  if (!served.has('/index.html'))
    problems.push('the home page is missing')
  for (const { src } of photos.flatMap(photo => photo.srcset)) {
    if (!served.has(src))
      problems.push(`${src} is missing`)
  }

  for (const file of files.filter(file => TEXT.test(file))) {
    const text = await fs.readFile(path.join(dist, file), 'utf8')
    if (secrets.some(secret => text.includes(secret)))
      problems.push(`${file} shows a Drive id`)
    if (!file.endsWith('.html'))
      continue
    const links = [...text.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(([, link]) => link)
      .concat([...text.matchAll(/\ssrcset="([^"]+)"/g)].flatMap(([, set]) => set.split(',').map(one => one.trim().split(' ')[0])))
    for (const link of new Set(links)) {
      const page = `http://site/${file.replaceAll('\\', '/')}`
      const { host, pathname } = new URL(link.replaceAll('&amp;', '&'), page)
      if (host === 'site' && !isServed(decodeURIComponent(pathname)))
        problems.push(`${file} has a dead link to ${pathname}`)
    }
  }

  for (const file of files.filter(file => PHOTO.test(file))) {
    const { exif, xmp, iptc } = await sharp(path.join(dist, file)).metadata()
    if (exif || xmp || iptc)
      problems.push(`${file} still has hidden metadata`)
  }

  if (problems.length)
    throw new Error(`The new version did not pass its check: ${problems.slice(0, 3).join('; ')}${problems.length > 3 ? ` and ${problems.length - 3} more` : ''}`)
}
