import fs from 'node:fs/promises'

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  }
  catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined)
      return fallback
    throw error
  }
}

export async function replaceJson(file, value) {
  await fs.writeFile(`${file}.new`, `${JSON.stringify(value, null, 2)}\n`)
  await fs.rename(`${file}.new`, file)
}
