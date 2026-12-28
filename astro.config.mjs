import { defineConfig } from 'astro/config'
import mdx from '@astrojs/mdx'
import sitemap from '@astrojs/sitemap'
import codeTheme from './src/styles/code-theme.mjs'

export default defineConfig({
  site: 'https://hidayattaufiqur.dev',
  output: 'static',
  // Astro 7's default whitespace mode drops spaces between inline elements that wrap across lines.
  compressHTML: true,
  integrations: [mdx(), sitemap()],
  markdown: { shikiConfig: { theme: codeTheme, wrap: true } },
})
