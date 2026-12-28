import assert from 'node:assert/strict'
import { test } from 'node:test'
import { externalLinkProblems, markExternalLinks } from '../links.mjs'

test('marks external links and keeps their rel tokens', () => {
  const html = `<a class="link" href="https://fno.hidayattaufiqur.dev">FnO</a>`
  assert.equal(markExternalLinks(html), `<a class="link" href="https://fno.hidayattaufiqur.dev" target="_blank" rel="noopener">FnO</a>`)
  assert.equal(markExternalLinks(`<a href="https://github.com/x" rel="me">GitHub</a>`), `<a href="https://github.com/x" target="_blank" rel="me noopener">GitHub</a>`)
  assert.equal(markExternalLinks(`<a href="https://x.test" rel="license noopener" target="_self">CC</a>`), `<a href="https://x.test" target="_blank" rel="license noopener">CC</a>`)
  assert.deepEqual(externalLinkProblems(markExternalLinks(html)), [])
})

test('leaves internal links alone', () => {
  for (const html of [
    `<a href="/about/">About</a>`,
    `<a href="#content">Skip</a>`,
    `<a href="mailto:a@b.test">mail</a>`,
    `<a href="/resume.pdf">CV</a>`,
    `<a href="/rss.xml">RSS</a>`,
    `<a href="https://hidayattaufiqur.dev/about/">self</a>`,
    `<a>no href</a>`,
  ]) {
    assert.equal(markExternalLinks(html), html)
    assert.deepEqual(externalLinkProblems(html), [])
  }
})

test('reports links that were missed', () => {
  assert.deepEqual(externalLinkProblems(`<a href="https://x.test">x</a>`), [
    'external link without target="_blank": https://x.test',
    'external link without noopener: https://x.test',
  ])
  assert.deepEqual(externalLinkProblems(`<a href="https://x.test" target="_blank">x</a>`), ['external link without noopener: https://x.test'])
  assert.deepEqual(externalLinkProblems(`<a href="/about/" target="_blank">x</a>`), ['internal link opens in a new tab: /about/'])
})
