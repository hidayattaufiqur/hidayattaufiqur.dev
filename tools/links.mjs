const ANCHOR = /<a\b[^>]*>/g
const OWN_HOST = 'hidayattaufiqur.dev'

const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]

const isExternal = (href, own) => /^(?:https?:)?\/\//.test(href) && new URL(href, 'https://x').hostname !== own

export function markExternalLinks(html, own = OWN_HOST) {
  return html.replace(ANCHOR, tag => {
    const href = attr(tag, 'href')
    if (!href || !isExternal(href, own)) return tag
    const rel = [...new Set([...(attr(tag, 'rel') ?? '').split(/\s+/).filter(Boolean), 'noopener'])]
    const bare = tag.replace(/\s(?:rel|target)="[^"]*"/g, '').replace(/>$/, '')
    return `${bare} target="_blank" rel="${rel.join(' ')}">`
  })
}

export function externalLinkProblems(html, own = OWN_HOST) {
  const problems = []
  for (const [tag] of html.matchAll(ANCHOR)) {
    const href = attr(tag, 'href')
    if (href === undefined) continue
    const rel = (attr(tag, 'rel') ?? '').split(/\s+/)
    if (isExternal(href, own)) {
      if (attr(tag, 'target') !== '_blank') problems.push(`external link without target="_blank": ${href}`)
      if (!rel.includes('noopener')) problems.push(`external link without noopener: ${href}`)
    }
    else if (attr(tag, 'target') === '_blank') problems.push(`internal link opens in a new tab: ${href}`)
  }
  return problems
}
