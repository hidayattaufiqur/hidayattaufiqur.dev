import fs from 'node:fs/promises'
import path from 'node:path'
import { prepare } from './image.mjs'
import { readJson, replaceJson } from './json.mjs'

const AT_ONCE = 6
const FLAGS = ['framed', 'veryDark', 'textOverlay', 'collage']

const slugify = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')

function albumOrder(a, b) {
  return (a === 'etc') - (b === 'etc') || a.localeCompare(b)
}

function publicRecord({ note, album, image }) {
  const { files, ...details } = image
  const srcset = files.map(({ width, name }) => ({ width, src: `/photos/${name}` }))
  const flags = Object.fromEntries(FLAGS.filter(flag => note[flag]).map(flag => [flag, true]))
  return { slug: note.slug, alt: note.alt, album: slugify(album), albumName: album, ...flags, ...details, src: srcset.at(-1).src, srcset }
}

function refuseSharedNames(records) {
  const seen = new Set()
  for (const { slug } of records) {
    if (seen.has(slug))
      throw new Error(`Two photos are both named "${slug}". Nothing was changed. Give one of them another slug in the notes file.`)
    seen.add(slug)
  }
}

export async function sync({ drive, describe, notes, albumHints = {}, notForAi = [], dataDir }) {
  const photosDir = path.join(dataDir, 'photos')
  const stateFile = path.join(dataDir, 'state.json')
  const state = await readJson(stateFile, {})
  const { albums, photos } = await drive.list()
  if (!photos.length && Object.keys(state).length)
    throw new Error('Drive shows no photos at all. Nothing was changed. Is the folder still shared with the reader account?')

  const order = Object.keys(albumHints)
  const rank = name => order.includes(name) ? order.indexOf(name) : order.length
  const aiAlbums = albums
    .filter(name => !notForAi.includes(name))
    .sort((a, b) => rank(a) - rank(b))
    .map(name => ({ name, hint: albumHints[name] }))

  await fs.mkdir(photosDir, { recursive: true })
  const next = {}
  const report = { added: [], changed: [], removed: [], failed: [], withoutDetails: [], recognisable: [], heldBack: [] }
  const taken = new Set([...Object.values(state).map(entry => entry.note.slug), ...Object.values(notes).map(note => note.slug)])

  function freeSlug(title) {
    const wanted = slugify(title)
    let slug = wanted
    for (let n = 2; taken.has(slug); n++)
      slug = `${wanted}-${n}`
    taken.add(slug)
    return slug
  }

  async function handle(photo) {
    const known = state[photo.id]
    const byHand = notes[photo.id]
    const newPicture = known?.md5 !== photo.md5
    const albumGone = !photo.album && !albums.includes(known?.album)
    const needsText = !byHand && (newPicture || albumGone)
    const released = byHand && known?.note.showsCoordinates
    let image = known?.image
    let note = byHand ?? known?.note

    if (newPicture || needsText || released) {
      const prepared = await prepare(await drive.download(photo))
      if (needsText) {
        const { title, ...described } = await describe(prepared.forAi, aiAlbums)
        note = { slug: known?.note.slug ?? freeSlug(title), ...described }
        if (note.people === 'recognisable')
          report.recognisable.push(note.slug)
      }
      if (prepared.exifProblem)
        report.withoutDetails.push(`${note.slug}: ${prepared.exifProblem}`)
      const files = prepared.copies.map(({ width }) => ({ width, name: `${note.slug}-${photo.md5.slice(0, 8)}-${width}.webp` }))
      if (!note.showsCoordinates) {
        for (const [index, { name }] of files.entries())
          await fs.writeFile(path.join(photosDir, name), prepared.copies[index].webp)
      }
      image = { files, ...prepared.details }
    }

    const album = photo.album ?? [note.album, known?.album].find(name => albums.includes(name))
    if (!album)
      throw new Error('it is in no album folder and its note names no existing album')
    next[photo.id] = { md5: photo.md5, added: photo.added, album, note, image }
    if (note.showsCoordinates)
      report.heldBack.push(`${photo.name}: coordinates are readable in the picture`)
    else if (!known || released)
      report.added.push(note.slug)
    else if (JSON.stringify(known) !== JSON.stringify(next[photo.id]))
      report.changed.push(note.slug)
  }

  const queue = [...photos]
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let photo = queue.shift(); photo; photo = queue.shift()) {
      try {
        await handle(photo)
      }
      catch (error) {
        report.failed.push(`${photo.name}: ${error.message}`)
        if (state[photo.id])
          next[photo.id] = state[photo.id]
      }
    }
  }))

  const kept = photos.filter(photo => next[photo.id])
  const records = kept
    .map(photo => next[photo.id])
    .filter(entry => !entry.note.showsCoordinates)
    .sort((a, b) => albumOrder(a.album, b.album) || b.added.localeCompare(a.added))
    .map(publicRecord)
  refuseSharedNames(records)

  for (const [id, entry] of Object.entries(state)) {
    if (!next[id])
      report.removed.push(entry.note.slug)
  }
  await replaceJson(stateFile, Object.fromEntries(kept.map(photo => [photo.id, next[photo.id]])))
  await replaceJson(path.join(dataDir, 'photos.json'), records)

  const wanted = new Set(records.flatMap(record => record.srcset.map(({ src }) => path.basename(src))))
  for (const file of await fs.readdir(photosDir)) {
    if (!wanted.has(file))
      await fs.rm(path.join(photosDir, file))
  }
  return { ...report, total: records.length }
}
