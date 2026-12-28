import { defineConfig } from 'astro/config'
import { glob, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import codeTheme from './src/styles/code-theme.mjs'
import { externalLinkProblems, markExternalLinks } from './tools/links.mjs'

export default defineConfig({
  site: 'https://hidayattaufiqur.dev',
  output: 'static',
  // Astro 7's default whitespace mode drops spaces between inline elements that wrap across lines.
  compressHTML: true,
  integrations: [mdx(), sitemap(), {
    name: 'external-links',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir)
        const problems = []
        let changed = 0
        for await (const file of glob('**/*.html', { cwd: root })) {
          const page = root + file
          const html = await readFile(page, 'utf8')
          const marked = markExternalLinks(html)
          if (marked !== html) {
            await writeFile(page, marked)
            changed++
          }
          problems.push(...externalLinkProblems(marked).map(problem => `${page}: ${problem}`))
        }
        if (problems.length) throw new Error(`external links still wrong after the build:\n${problems.join('\n')}`)
        logger.info(`marked links in ${changed} pages, 0 external links left without target="_blank"`)
      },
    },
  }],
  markdown: { shikiConfig: { theme: codeTheme, wrap: true } },
})
