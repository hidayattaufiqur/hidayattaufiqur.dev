import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { openDescriber, readKey } from './lib/describe.mjs'
import { openDrive } from './lib/drive.mjs'
import { request } from './lib/http.mjs'
import { readJson } from './lib/json.mjs'
import { publish } from './lib/publish.mjs'
import { sync } from './lib/sync.mjs'
import { verify } from './lib/verify.mjs'

const run = promisify(execFile)
const here = import.meta.dirname
const site = path.dirname(here)
const dist = path.join(site, 'dist')
const { values: options } = parseArgs({ options: { config: { type: 'string', default: 'config.json' }, rebuild: { type: 'boolean', default: false } } })
const config = await readJson(path.join(here, options.config))
const dataDir = path.join(here, config.dataDir)

async function syncPhotos() {
  return sync({
    drive: await openDrive(await readJson(config.driveKeyFile), config.driveFolderId),
    describe: async (jpeg, albums) => openDescriber({ ...config.ai, key: await readKey(config.ai) })(jpeg, albums),
    notes: await readJson(path.join(here, config.notesFile)),
    albumHints: config.albumHints,
    notForAi: config.notForAi,
    dataDir,
  })
}

async function build() {
  const photos = path.join(site, 'public/photos')
  await fs.rm(photos, { recursive: true, force: true })
  await fs.cp(path.join(dataDir, 'photos'), photos, { recursive: true })
  await fs.copyFile(path.join(dataDir, 'photos.json'), path.join(site, 'src/data/photos.json'))
  await fs.rm(dist, { recursive: true, force: true })
  try {
    await run(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], { cwd: site, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }, maxBuffer: 2 ** 26 })
  }
  catch (error) {
    console.error(error.stdout, error.stderr)
    const missing = /No photo with slug "([^"]+)"/.exec(error.stderr + error.stdout)?.[1]
    throw new Error(missing
      ? `a page needs the photo "${missing}", but it is not in the Drive folder any more. Put it back, or choose another photo for that page.`
      : 'the site could not be built. The details are in the log of the site-photos service.')
  }
}

async function upload() {
  try {
    await run('rsync', ['-rlc', '--chmod=D755,F644', '--delay-updates', '--delete-after', `${dist}/`, `${config.publish.folder}/`], { maxBuffer: 2 ** 26 })
  }
  catch (error) {
    console.error(error.stderr)
    throw new Error(`the files could not be copied to the live folder: ${error.stderr}`)
  }
}

async function confirm(files) {
  for (const file of ['/', ...files.slice(0, 5)])
    await request(config.publish.url + file, { label: file })
}

async function send(text) {
  const sending = run('hermes', ['send', '--to', config.message.to, '--subject', config.message.subject, '--quiet', '--file', '-'], { timeout: 120_000 })
  sending.child.stdin.end(text)
  await sending
}

const result = await publish({
  sync: syncPhotos,
  build,
  verify: facts => verify(dist, facts),
  upload,
  confirm,
  send,
  dataDir,
  url: config.publish.url,
  rebuild: options.rebuild,
})
console.log(JSON.stringify(result, null, 2))
