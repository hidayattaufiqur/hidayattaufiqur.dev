import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import readExif from 'exif-reader'
import sharp from 'sharp'
import { openDescriber, parseDescription } from '../lib/describe.mjs'
import { sync } from '../lib/sync.mjs'

const ALBUMS = ['etc', 'moon', 'sky']
const GPS = { GPSLatitudeRef: 'S', GPSLatitude: '6/1 12/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '106/1 49/1 0/1' }

const jpeg = (red, exif = true) => {
  const image = sharp({ create: { width: 1800, height: 1200, channels: 3, background: { r: red, g: 40, b: 90 } } }).jpeg()
  return (exif
    ? image.withExif({
        IFD0: { Model: 'Pixel 8 Pro' },
        IFD2: { DateTimeOriginal: '2026:11:02 18:05:33', ExposureTime: '1/60', FNumber: '168/100', ISOSpeedRatings: '320', FocalLengthIn35mmFilm: '25' },
        IFD3: GPS,
      })
    : image).toBuffer()
}

const drivePhoto = (id, album, bytes) => ({ id, name: `${id}.jpg`, album, bytes, md5: createHash('md5').update(bytes).digest('hex'), added: `2026-01-0${id.length}T00:00:00Z` })

async function setup(photos) {
  const calls = { downloads: 0, descriptions: 0 }
  const world = {
    photos,
    calls,
    dataDir: await fs.mkdtemp(path.join(os.tmpdir(), 'photo-sync-')),
    notes: {},
    drive: {
      list: async () => ({ albums: ALBUMS, photos: world.photos }),
      download: async (photo) => {
        calls.downloads++
        return photo.bytes
      },
    },
    describe: async () => {
      calls.descriptions++
      return { title: 'Red Square', alt: 'A plain red square in flat light', album: 'sky', people: 'none', showsCoordinates: false }
    },
    run: () => sync(world),
    published: async () => JSON.parse(await fs.readFile(path.join(world.dataDir, 'photos.json'), 'utf8')),
    files: async () => (await fs.readdir(path.join(world.dataDir, 'photos'))).sort(),
  }
  return world
}

test('keeps the camera details and drops the location', async () => {
  const bytes = await jpeg(200)
  const source = readExif((await sharp(bytes).metadata()).exif)
  assert.ok(source.GPSInfo?.GPSLatitude, 'the test photo must have a location')

  const world = await setup([drivePhoto('a', 'moon', bytes)])
  await world.run()
  const [photo] = await world.published()
  const { date, time, camera, focal, aperture, shutter, iso } = photo
  assert.deepEqual({ date, time, camera, focal, aperture, shutter, iso }, { date: '2026.11.02', time: '18:05', camera: 'Pixel 8 Pro', focal: '25mm', aperture: 'f/1.7', shutter: '1/60s', iso: 'ISO320' })
  assert.doesNotMatch(JSON.stringify(photo), /gps|latitude|longitude/i)
  const files = await world.files()
  assert.deepEqual(files, ['1500', '480', '900'].map(width => `red-square-${world.photos[0].md5.slice(0, 8)}-${width}.webp`))
  for (const file of files) {
    const { exif, xmp, iptc } = await sharp(path.join(world.dataDir, 'photos', file)).metadata()
    assert.deepEqual([exif, xmp, iptc], [undefined, undefined, undefined])
  }
})

test('the copy for the AI has no metadata', async () => {
  const world = await setup([drivePhoto('a', null, await jpeg(200))])
  let seen
  const describe = world.describe
  world.describe = async (small, albums) => {
    seen = await sharp(small).metadata()
    return describe(small, albums)
  }
  await world.run()
  assert.equal(seen.width, 900)
  assert.equal(seen.exif, undefined)
})

test('the published list has no Drive id', async () => {
  const world = await setup([drivePhoto('drive-secret', 'sky', await jpeg(10))])
  await world.run()
  assert.doesNotMatch(JSON.stringify(await world.published()), /drive-secret/)
})

test('a loose photo gets the album from the AI, a photo in a folder keeps the folder', async () => {
  const world = await setup([drivePhoto('a', null, await jpeg(200)), drivePhoto('bb', 'moon', await jpeg(100))])
  await world.run()
  assert.deepEqual((await world.published()).map(photo => photo.album), ['moon', 'sky'])
})

test('two photos with the same title get different names', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200)), drivePhoto('bb', 'sky', await jpeg(100))])
  await world.run()
  assert.deepEqual((await world.published()).map(photo => photo.slug).sort(), ['red-square', 'red-square-2'])
})

test('hand-written notes win over the AI', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200))])
  world.notes = { a: { slug: 'my-name', alt: 'My own words' } }
  await world.run()
  assert.equal(world.calls.descriptions, 0)
  assert.equal((await world.published())[0].alt, 'My own words')
})

test('a second run does no work', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200))])
  await world.run()
  const before = await world.published()
  const report = await world.run()
  assert.deepEqual(world.calls, { downloads: 1, descriptions: 1 })
  assert.deepEqual([report.added, report.changed, report.removed, report.failed], [[], [], [], []])
  assert.deepEqual(await world.published(), before)
})

test('a photo removed from Drive leaves the site', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200)), drivePhoto('bb', 'moon', await jpeg(100))])
  await world.run()
  world.photos = [world.photos[1]]
  const report = await world.run()
  assert.equal(report.removed.length, 1)
  assert.equal((await world.published()).length, 1)
  assert.equal((await world.files()).length, 3)
})

test('when Drive fails or shows nothing, everything stays', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200))])
  await world.run()
  const before = [await world.published(), await world.files()]
  world.photos = []
  await assert.rejects(world.run(), /no photos at all/)
  world.drive.list = async () => {
    throw new Error('Drive list: HTTP 500')
  }
  await assert.rejects(world.run(), /HTTP 500/)
  assert.deepEqual([await world.published(), await world.files()], before)
})

test('a photo the AI cannot describe waits, the others go on, and the next run tries again', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200)), drivePhoto('bb', 'moon', await jpeg(100))])
  world.notes = { a: { slug: 'my-name', alt: 'My own words' } }
  const describe = world.describe
  world.describe = async () => {
    throw new Error('AI description: HTTP 503')
  }
  const report = await world.run()
  assert.equal(report.failed.length, 1)
  assert.deepEqual((await world.published()).map(photo => photo.slug), ['my-name'])
  world.describe = describe
  await world.run()
  assert.equal((await world.published()).length, 2)
})

test('a photo without camera details still works', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200, false))])
  await world.run()
  const [photo] = await world.published()
  assert.deepEqual([photo.date, photo.camera, photo.focal, photo.iso], [null, null, null, null])
})

test('an AI answer with an unknown album or no alt text is refused', () => {
  const answer = change => JSON.stringify({ title: 'red tower', alt: 'A red tower against a dark sky', album: 'sky', people: 'none', showsCoordinates: false, ...change })
  const albums = ALBUMS.map(name => ({ name }))
  assert.equal(parseDescription(`Here you go: ${answer({})}`, albums).album, 'sky')
  assert.throws(() => parseDescription(answer({ album: 'food' }), albums), /album/)
  assert.throws(() => parseDescription(answer({ alt: '' }), albums), /alt/)
  assert.throws(() => parseDescription('sorry', albums), /JSON/)
})

test('a replaced photo gets new text and keeps its address', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200))])
  await world.run()
  const oldFiles = await world.files()
  world.photos = [drivePhoto('a', 'sky', await jpeg(20))]
  world.describe = async () => ({ title: 'Blue Face', alt: 'A person in front of a blue wall', album: 'sky', people: 'recognisable', showsCoordinates: false })
  const report = await world.run()
  const [photo] = await world.published()
  assert.deepEqual([photo.slug, photo.alt], ['red-square', 'A person in front of a blue wall'])
  assert.deepEqual(report.recognisable, ['red-square'])
  assert.equal((await world.files()).some(file => oldFiles.includes(file)), false)
})

test('two photos with one name stop the run and change nothing', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200)), drivePhoto('bb', 'moon', await jpeg(100))])
  world.notes = { bb: { slug: 'other', alt: 'Another square, by hand' } }
  await world.run()
  const before = await world.published()
  world.notes.bb.slug = 'red-square'
  await assert.rejects(world.run(), /both named "red-square"/)
  assert.deepEqual(await world.published(), before)
})

test('a failed replacement leaves the old picture intact', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200))])
  await world.run()
  const before = [await world.published(), await world.files()]
  world.photos = [drivePhoto('a', 'sky', await jpeg(20))]
  world.describe = async () => {
    throw new Error('AI description: HTTP 503')
  }
  assert.equal((await world.run()).failed.length, 1)
  assert.deepEqual([await world.published(), await world.files()], before)
})

test('a loose photo gets a new album when its folder is gone', async () => {
  const world = await setup([drivePhoto('a', null, await jpeg(200)), drivePhoto('bb', 'moon', await jpeg(100))])
  await world.run()
  world.drive.list = async () => ({ albums: ['etc', 'moon'], photos: world.photos })
  world.describe = async (_, albums) => ({ title: 'x', alt: 'A plain red square in flat light', album: albums[0].name, people: 'none', showsCoordinates: false })
  await world.run()
  assert.deepEqual((await world.published()).map(photo => photo.album), ['moon', 'etc'])
})

test('only known fields of a note are published', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200))])
  world.notes = { a: { slug: 's', alt: 'My own words', place: 'my home', framed: true } }
  await world.run()
  const [photo] = await world.published()
  assert.equal(photo.framed, true)
  assert.doesNotMatch(JSON.stringify(photo), /my home/)
})

test('damaged or empty camera details never block a photo', async () => {
  const good = await jpeg(200)
  const start = good.indexOf('Exif\0\0') + 6
  const damaged = Buffer.from(good)
  damaged.fill(0xFF, start, start + 8)
  const unset = await sharp({ create: { width: 600, height: 400, channels: 3, background: 'red' } }).jpeg()
    .withExif({ IFD0: { Model: 'X' }, IFD2: { DateTimeOriginal: '0000:00:00 00:00:00', ExposureTime: '1/0' } }).toBuffer()
  const world = await setup([drivePhoto('a', 'sky', damaged), drivePhoto('bb', 'sky', unset)])
  const report = await world.run()
  assert.deepEqual([report.failed.length, report.total, report.withoutDetails.length], [0, 2, 1])
  for (const photo of await world.published())
    assert.deepEqual([photo.date, photo.shutter], [null, null])
})

test('a key file with two lines is refused without showing the key', () => {
  assert.throws(() => openDescriber({ url: 'http://127.0.0.1:9', model: 'm', key: 'sk-one\nsk-two' }), error => !/sk-/.test(error.message))
})

test('a photo with readable coordinates is held back until the owner writes a note for it', async () => {
  const world = await setup([drivePhoto('a', 'sky', await jpeg(200)), drivePhoto('bb', 'moon', await jpeg(100))])
  world.notes = { bb: { slug: 'other', alt: 'Another square, by hand' } }
  world.describe = async () => {
    world.calls.descriptions++
    return { title: 'Red Square', alt: 'A plain red square in flat light', album: 'sky', people: 'none', showsCoordinates: true }
  }
  for (let run = 0; run < 2; run++) {
    const report = await world.run()
    assert.deepEqual([report.heldBack.length, report.failed.length], [1, 0])
    assert.deepEqual((await world.published()).map(photo => photo.slug), ['other'])
    assert.equal((await world.files()).some(file => file.startsWith('red-square')), false)
  }
  assert.equal(world.calls.descriptions, 1)

  world.notes.a = { slug: 'released', alt: 'A square I want to show' }
  const report = await world.run()
  assert.deepEqual([report.added, report.heldBack], [['released'], []])
  assert.equal((await world.files()).filter(file => file.startsWith('released')).length, 3)
})
