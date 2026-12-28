const MOST = 8
const LONGEST_PROBLEM = 300
const LONGEST_MESSAGE = 1800 // Discord refuses more than 2000 characters, title included

const count = (list, one, many) => `${list.length} ${list.length === 1 ? one : many}`
const listed = lines => [...lines.slice(0, MOST), ...(lines.length > MOST ? [`- and ${lines.length - MOST} more`] : [])]
const camera = photo => [photo.camera, photo.focal, photo.aperture, photo.shutter, photo.iso].filter(Boolean).join(', ') || 'none in the file'

export function compare(before, after) {
  const old = new Map(before.map(photo => [photo.slug, JSON.stringify(photo)]))
  const slugs = new Set(after.map(photo => photo.slug))
  return {
    added: after.filter(photo => !old.has(photo.slug)),
    changed: after.filter(photo => old.has(photo.slug) && old.get(photo.slug) !== JSON.stringify(photo)),
    removed: before.filter(photo => !slugs.has(photo.slug)),
  }
}

export function published({ added, changed, removed }, { url, withFaces }) {
  const parts = []
  if (added.length) {
    parts.push([`**${count(added, 'new photo is', 'new photos are')} live**`, ...listed(added.map(photo => [
      `- ${photo.alt}`,
      `  ${url}/photography/${photo.album}/#${photo.slug}`,
      `  Camera details: ${camera(photo)}`,
      ...(withFaces.has(photo.slug) ? ['  A face can be recognised. Remove the photo from Drive if you don\'t want that.'] : []),
    ].join('\n')))])
  }
  if (changed.length)
    parts.push([`**${count(changed, 'photo was', 'photos were')} updated**`, ...listed(changed.map(photo => `- ${photo.alt}`))])
  if (removed.length)
    parts.push([`**${count(removed, 'photo is', 'photos are')} off the site**, because they left the Drive folder or were held back`, ...listed(removed.map(photo => `- ${photo.alt}`))])
  return parts.map(lines => lines.join('\n'))
}

export function troubles(before, now) {
  const fresh = now.filter(problem => !before.includes(problem))
  const solved = before.filter(problem => !now.includes(problem))
  return [
    ...(fresh.length ? [['**Needs a look**. The rest of the site is still online.', ...listed(fresh.map(problem => `- ${problem}`))].join('\n')] : []),
    ...(solved.length ? [['**Solved**', ...listed(solved.map(problem => `- ${problem}`))].join('\n')] : []),
  ]
}

export function short(problem) {
  const line = problem.trim().replace(/\s*\n[^]*$/, ' ...')
  return line.length > LONGEST_PROBLEM ? `${line.slice(0, LONGEST_PROBLEM)}...` : line
}

export function split(text) {
  const messages = ['']
  for (const line of text.split('\n')) {
    if (messages.at(-1).length + line.length > LONGEST_MESSAGE)
      messages.push('')
    messages.push(`${messages.pop()}${line}\n`)
  }
  return messages.map(message => message.trim()).filter(Boolean)
}
