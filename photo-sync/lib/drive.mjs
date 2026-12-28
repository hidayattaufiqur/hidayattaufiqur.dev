import { createHash, createSign } from 'node:crypto'
import { request } from './http.mjs'

const API = 'https://www.googleapis.com/drive/v3/files'
const FOLDER = 'application/vnd.google-apps.folder'

const base64url = value => Buffer.from(JSON.stringify(value)).toString('base64url')

async function accessToken(key) {
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    aud: key.token_uri,
    iat: now,
    exp: now + 3600,
  }
  const unsigned = `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url(claims)}`
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url')
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: `${unsigned}.${signature}`,
  })
  return JSON.parse(await request(key.token_uri, { label: 'Google login', method: 'POST', body })).access_token
}

export async function openDrive(key, rootId) {
  const headers = { authorization: `Bearer ${await accessToken(key)}` }

  async function children(folderId) {
    const found = []
    let pageToken
    do {
      const query = new URLSearchParams({
        q: `'${folderId}' in parents and trashed = false`,
        fields: 'nextPageToken,files(id,name,mimeType,md5Checksum,createdTime)',
        pageSize: '1000',
        ...(pageToken && { pageToken }),
      })
      const page = JSON.parse(await request(`${API}?${query}`, { label: 'Drive list', headers }))
      found.push(...page.files)
      pageToken = page.nextPageToken
    } while (pageToken)
    return found
  }

  async function photosIn(folderId, album) {
    const items = await children(folderId)
    const nested = await Promise.all(items.filter(item => item.mimeType === FOLDER).map(folder => photosIn(folder.id, album)))
    const photos = items
      .filter(item => item.mimeType.startsWith('image/'))
      .map(({ id, name, md5Checksum, createdTime }) => ({ id, name, album, md5: md5Checksum, added: createdTime }))
    return photos.concat(...nested)
  }

  async function list() {
    const top = await children(rootId)
    const folders = top.filter(item => item.mimeType === FOLDER)
    const loose = top
      .filter(item => item.mimeType.startsWith('image/'))
      .map(({ id, name, md5Checksum, createdTime }) => ({ id, name, album: null, md5: md5Checksum, added: createdTime }))
    const inAlbums = await Promise.all(folders.map(folder => photosIn(folder.id, folder.name.trim())))
    return { albums: folders.map(folder => folder.name.trim()), photos: loose.concat(...inAlbums) }
  }

  async function download(photo) {
    const bytes = await request(`${API}/${photo.id}?alt=media`, { label: `Drive download ${photo.name}`, headers, timeout: 180_000 })
    if (createHash('md5').update(bytes).digest('hex') !== photo.md5)
      throw new Error(`Drive download ${photo.name}: the file arrived damaged`)
    return bytes
  }

  return { list, download }
}
