import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import sharp from 'sharp'
import { publish } from '../lib/publish.mjs'
import { verify } from '../lib/verify.mjs'

const photo = (slug, extra) => ({ slug, alt: `A ${slug}`, album: 'sky', camera: 'Pixel 8 Pro', iso: 'ISO50', src: `/photos/${slug}-900.webp`, srcset: [{ width: 900, src: `/photos/${slug}-900.webp` }], ...extra })
const quiet = { failed: [], heldBack: [] }

async function setup(photos) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-'))
  const calls = []
  const sent = []
  const step = name => async () => void calls.push(name)
  const world = {
    dataDir,
    calls,
    sent,
    url: 'https://site.test',
    people: 'none',
    photos,
    report: quiet,
    sync: async () => {
      const state = Object.fromEntries(world.photos.map(({ slug }) => [`id-${slug}`, { note: { slug, people: world.people } }]))
      await fs.writeFile(path.join(dataDir, 'photos.json'), JSON.stringify(world.photos))
      await fs.writeFile(path.join(dataDir, 'state.json'), JSON.stringify(state))
      return world.report
    },
    build: step('build'),
    verify: step('verify'),
    upload: step('upload'),
    confirm: step('confirm'),
    send: async text => void sent.push(text),
    run: async (extra) => {
      calls.length = 0
      sent.length = 0
      return publish({ ...world, ...extra })
    },
  }
  return world
}

const failing = message => async () => {
  throw new Error(message)
}

test('publishes in order, then tells what is new', async () => {
  const world = await setup([photo('cloud')])
  await world.run()
  assert.deepEqual(world.calls, ['build', 'verify', 'upload', 'confirm'])
  assert.match(world.sent[0], /1 new photo is live/)
  assert.match(world.sent[0], /https:\/\/site\.test\/photography\/sky\/#cloud/)
  assert.match(world.sent[0], /Camera details: Pixel 8 Pro, ISO50/)
})

test('a day without changes does nothing and stays silent', async () => {
  const world = await setup([photo('cloud')])
  await world.run()
  await world.run()
  assert.deepEqual([world.calls, world.sent], [[], []])
  await world.run({ rebuild: true })
  assert.deepEqual([world.calls.length, world.sent], [4, []])
})

for (const [step, before] of [['build', []], ['verify', ['build']], ['upload', ['build', 'verify']]]) {
  test(`a failing ${step} publishes nothing, reports it once and is tried again`, async () => {
    const world = await setup([photo('cloud')])
    await world.run()
    world.photos = [photo('cloud'), photo('moon')]
    await world.run({ [step]: failing('it broke') })
    assert.deepEqual(world.calls, before)
    assert.match(world.sent[0], /Needs a look[^]*not published: it broke/)
    assert.doesNotMatch(world.sent[0], /live\*\*/)
    await world.run({ [step]: failing('it broke') })
    assert.deepEqual(world.sent, [])
    await world.run()
    assert.match(world.sent[0], /1 new photo is live[^]*moon[^]*Solved/)
  })
}

test('an unreachable Drive leaves the site alone and is reported', async () => {
  const world = await setup([photo('cloud')])
  await world.run()
  await world.run({ sync: failing('HTTP 503') })
  assert.deepEqual(world.calls, [])
  assert.match(world.sent[0], /Could not check the Drive folder: HTTP 503/)
})

test('a message that could not be sent goes out with the next run', async () => {
  const world = await setup([photo('cloud')])
  await assert.rejects(world.run({ send: failing('Discord is down') }), /Discord is down/)
  await world.run()
  assert.deepEqual(world.calls, [])
  assert.match(world.sent[0], /1 new photo is live/)
})

test('a held back photo is reported once', async () => {
  const world = await setup([photo('cloud')])
  world.report = { failed: [], heldBack: ['tower.jpg: coordinates are readable in the picture'] }
  await world.run()
  assert.match(world.sent[0], /Held back, not on the site: tower\.jpg/)
  await world.run()
  assert.deepEqual(world.sent, [])
})

test('says which photos left and which show a face', async () => {
  const world = await setup([photo('cloud')])
  await world.run()
  world.photos = [photo('portrait')]
  world.people = 'recognisable'
  await world.run()
  assert.match(world.sent[0], /A face can be recognised[^]*1 photo is off the site[^]*A cloud/)
})

test('a long error stays readable and is not reported again', async () => {
  const world = await setup([photo('cloud')])
  const upload = failing(`no permission\n${'and more\n'.repeat(1000)}`)
  await world.run({ upload })
  assert.match(world.sent[0], /not published: no permission \.\.\.$/)
  await world.run({ upload })
  assert.deepEqual(world.sent, [])
})

test('many new photos fit in messages Discord accepts', async () => {
  const world = await setup(Array.from({ length: 12 }, (_, n) => photo(`cloud-${n}`, { alt: `${n} ${'cloud '.repeat(33)}`.trim() })))
  await world.run()
  assert.ok(world.sent.length > 1)
  assert.ok(world.sent.every(text => text.length <= 1900))
  assert.match(world.sent.join('\n'), /12 new photos are live[^]*#cloud-7\n[^]*and 4 more/)
})

async function builtSite(change = async () => {}) {
  const dist = await fs.mkdtemp(path.join(os.tmpdir(), 'dist-'))
  await fs.mkdir(path.join(dist, 'photos'))
  await fs.mkdir(path.join(dist, 'about'))
  const picture = sharp({ create: { width: 90, height: 60, channels: 3, background: '#123456' } })
  await picture.clone().webp().toFile(path.join(dist, 'photos/cloud-900.webp'))
  await fs.writeFile(path.join(dist, 'index.html'), '<a href="/about/#me">x</a><img src="/photos/cloud-900.webp" srcset="/photos/cloud-900.webp 900w"><a href="https://other.test/x">x</a>')
  await fs.writeFile(path.join(dist, 'about/index.html'), '<a href="../">home</a>')
  await change(dist, picture)
  return verify(dist, { photos: [photo('cloud')], secrets: ['id-cloud'] })
}

test('accepts a complete site', () => builtSite())
for (const [name, change, reason] of [
  ['a dead link', dist => fs.appendFile(path.join(dist, 'index.html'), '<a href="/gone/">x</a>'), /dead link to \/gone\//],
  ['a missing photo', dist => fs.rm(path.join(dist, 'photos/cloud-900.webp')), /cloud-900\.webp is missing/],
  ['a missing home page', dist => fs.rm(path.join(dist, 'index.html')), /home page is missing/],
  ['a Drive id', dist => fs.appendFile(path.join(dist, 'about/index.html'), 'id-cloud'), /shows a Drive id/],
  ['hidden metadata', (dist, picture) => picture.withExif({ IFD0: { Model: 'Pixel' } }).webp().toFile(path.join(dist, 'photos/cloud-900.webp')), /hidden metadata/],
])
  test(`refuses ${name}`, () => assert.rejects(builtSite(change), reason))
