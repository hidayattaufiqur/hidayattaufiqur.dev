import path from 'node:path'
import { readJson, replaceJson } from './json.mjs'
import { compare, published, short, split, troubles } from './message.mjs'

export async function publish({ sync, build, verify, upload, confirm, send, dataDir, url, rebuild = false }) {
  const memoryFile = path.join(dataDir, 'published.json')
  const memory = await readJson(memoryFile, { photos: [], problems: [], unsent: [] })
  const found = []
  const news = []

  try {
    const report = await sync()
    found.push(
      ...report.failed.map(problem => `Not online yet, I will try again tomorrow: ${problem}`),
      ...report.heldBack.map(problem => `Held back, not on the site: ${problem}`),
    )
  }
  catch (error) {
    found.push(`Could not check the Drive folder: ${error.message}`)
  }

  const photos = await readJson(path.join(dataDir, 'photos.json'), [])
  const state = await readJson(path.join(dataDir, 'state.json'), {})
  const isNew = JSON.stringify(photos) !== JSON.stringify(memory.photos)
  if (photos.length && (isNew || rebuild)) {
    try {
      await build()
      await verify({ photos, secrets: Object.keys(state) })
      await upload()
      const withFaces = new Set(Object.values(state).filter(({ note }) => note.people === 'recognisable').map(({ note }) => note.slug))
      const changes = compare(memory.photos, photos)
      news.push(...published(changes, { url, withFaces }))
      memory.photos = photos
      await confirm(changes.added.map(photo => photo.src)).catch(error => found.push(`Published, but the site does not answer as expected: ${error.message}`))
    }
    catch (error) {
      found.push(`The new version was not published: ${error.message}`)
    }
  }

  const problems = found.map(short)
  memory.unsent.push(...news, ...troubles(memory.problems, problems))
  memory.problems = problems
  await replaceJson(memoryFile, memory)
  if (memory.unsent.length) {
    for (const message of split(memory.unsent.join('\n\n')))
      await send(message)
    await replaceJson(memoryFile, { ...memory, unsent: [] })
  }
  return { online: memory.photos.length, message: memory.unsent, problems }
}
