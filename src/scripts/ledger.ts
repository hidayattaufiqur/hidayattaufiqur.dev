import { wear } from '@/scripts/ink'
import { bind, rememberedPlace, rememberPlace, scrollTo } from '@/scripts/keys'

const root = document.querySelector<HTMLElement>('.ledger')!
const preview = root.querySelector<HTMLElement>('[data-preview]')!
const query = root.querySelector<HTMLInputElement>('[data-query]')
const nothing = root.querySelector<HTMLElement>('[data-nothing]')!
const status = root.querySelector<HTMLElement>('[data-status]')
const bar = root.querySelector<HTMLElement>('.filters')!
const years = [...root.querySelectorAll<HTMLElement>('.year')]
const rows = [...root.querySelectorAll<HTMLElement>('.row')]
const wide = matchMedia('(min-width: 68.75rem)')
const firstRow = root.querySelector<HTMLElement>('[data-first]')!
const HOVER_DELAY = 40
const REACHING_DELAY = 200
const SCROLL_REST = 150
const PATH_STEP = 6

const mainLink = (row: HTMLElement) => row.querySelector<HTMLAnchorElement>('[data-main]')!
const thumbs = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>('.thumb')]
const visibleRows = () => rows.filter(row => row.checkVisibility())
const visibleLinks = (row: HTMLElement) => [mainLink(row), ...thumbs(row).slice(1)]

let activeRow: HTMLElement | null = firstRow
let shown: HTMLElement | null = thumbs(firstRow)[0] ?? firstRow

function preload(row?: HTMLElement) {
  const template = row?.querySelector('template')
  if (template) document.importNode(template.content, true)
}

/** Keeps as many whole paragraphs as fit above the key hints, and shortens the first one only when it stands alone. */
function fitExcerpt() {
  const excerpt = preview.querySelector<HTMLElement>('[data-excerpt]')
  if (!excerpt) return
  const [first, ...others] = excerpt.children as unknown as HTMLElement[]
  const overflows = () => excerpt.scrollHeight > excerpt.clientHeight + 1
  excerpt.hidden = false
  first.style.webkitLineClamp = ''
  for (const paragraph of others) paragraph.hidden = false
  while (others.length && overflows()) others.pop()!.hidden = true
  if (!overflows()) return
  const lines = Math.floor(excerpt.clientHeight / parseFloat(getComputedStyle(first).lineHeight))
  excerpt.hidden = lines < 2
  first.style.webkitLineClamp = String(lines)
}

function deactivate() {
  activeRow?.classList.remove('is-active')
  root.querySelector('.thumb.is-active')?.classList.remove('is-active')
  activeRow = shown = null
}

function showNothing() {
  deactivate()
  preview.replaceChildren()
}

function activate(row: HTMLElement, thumb: HTMLElement | undefined = thumbs(row)[0]) {
  const source = thumb ?? row
  if (source === shown) return
  deactivate()
  shown = source
  activeRow = row
  row.classList.add('is-active')
  thumb?.classList.add('is-active')
  const exposure = row.querySelector('[data-exposure]')
  if (exposure && thumb) exposure.textContent = thumb.dataset.exposureLine!
  if (!wide.matches) return
  wear(thumb?.dataset.ink)
  preview.replaceChildren(document.importNode(source.querySelector('template')!.content, true))
  fitExcerpt()
  const near = visibleRows()
  preload(near[near.indexOf(row) + 1])
  preload(near[near.indexOf(row) - 1])
}

function focusLink(row: HTMLElement, link: HTMLElement) {
  hoverPaused = true
  link.focus({ preventScroll: true })
  row.scrollIntoView({ block: 'nearest' })
}

function move(step: number) {
  const list = visibleRows()
  const next = list[activeRow ? list.indexOf(activeRow) + step : 0]
  if (next) focusLink(next, mainLink(next))
  return Boolean(next)
}

function moveFrame(step: number) {
  if (!activeRow) return false
  const links = visibleLinks(activeRow)
  const current = Math.max(0, thumbs(activeRow).findIndex(thumb => thumb.classList.contains('is-active')))
  const next = links[current + step]
  if (next) focusLink(activeRow, next)
  return Boolean(next)
}

function applyFilter() {
  if (!query) return
  const words = query.value.toLowerCase().split(/\s+/).filter(Boolean)
  for (const row of rows) row.hidden = !words.every(word => row.dataset.search!.includes(word))
  for (const year of years) year.hidden = !year.querySelector('.row:not([hidden])')
  const matches = visibleRows()
  nothing.hidden = matches.length > 0
  status!.textContent = words.length ? `${matches.length} of ${rows.length}` : ''
  if (!matches.length) showNothing()
  else if (!activeRow || !matches.includes(activeRow)) activate(matches.includes(firstRow) ? firstRow : matches[0])
}

function markCurrentFilter() {
  const current = location.hash.slice(1) || 'all'
  for (const link of root.querySelectorAll<HTMLElement>('[data-filter]'))
    link.setAttribute('aria-current', String(link.dataset.filter === current))
}

function moveToEnd(at: 0 | -1) {
  const row = visibleRows().at(at)
  if (row) focusLink(row, mainLink(row))
  scrollTo(at ? document.documentElement.scrollHeight : 0)
}

const categories = [...bar.querySelectorAll<HTMLAnchorElement>('a:not([data-filter])')]
const openCategory = (step: number) => categories[categories.findIndex(link => link.ariaCurrent) + step]?.click()
const moveAcross = (step: number) => categories.length ? openCategory(step) : moveFrame(step)

const down = () => move(1)
const up = () => move(-1)
const right = () => moveAcross(1)
const left = () => moveAcross(-1)
bind({
  j: down, ArrowDown: down, k: up, ArrowUp: up,
  l: right, ArrowRight: right, h: left, ArrowLeft: left,
  'g g': () => moveToEnd(0),
  G: () => moveToEnd(-1),
  '/': () => { query?.focus(); query?.select(); return Boolean(query) },
  Enter: () => document.activeElement === document.body && activeRow ? mainLink(activeRow).click() : false,
}, () => wide.matches && !document.querySelector('dialog[open]'))

query?.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { query.value = ''; applyFilter(); query.blur() }
  if (event.key !== 'ArrowDown' && event.key !== 'Enter') return
  const first = visibleRows()[0]
  if (first) focusLink(first, mainLink(first))
  event.preventDefault()
})

let hoverPaused = false
let hoverTimer = 0
let scrollTimer = 0
let scrolling = false
let pointer = { x: 0, y: 0 }
let reaching = false
let pending: Element | null = null

function activateUnder(target: Element | null) {
  const row = target?.closest<HTMLElement>('.row')
  if (row && !hoverPaused) activate(row, target!.closest<HTMLElement>('.thumb') ?? undefined)
}

/** Whether the pointer's path, carried on, enters the preview: its links must stay in place while someone moves towards them. */
function isReachingForPreview(x: number, y: number) {
  const across = x - pointer.x
  const area = preview.getBoundingClientRect()
  const landing = y + (y - pointer.y) / across * (area.left - x)
  return across > 0 && landing > area.top && landing < area.bottom
}

function activateSoon() {
  clearTimeout(hoverTimer)
  if (pending) hoverTimer = window.setTimeout(() => { activateUnder(pending); pending = null }, reaching ? REACHING_DELAY : HOVER_DELAY)
}

root.addEventListener('pointermove', (event) => {
  if (!event.movementX && !event.movementY) return
  hoverPaused = false
  if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < PATH_STEP) return
  const wasReaching = reaching
  reaching = isReachingForPreview(event.clientX, event.clientY)
  pointer = { x: event.clientX, y: event.clientY }
  if (reaching || wasReaching) activateSoon()
})
root.addEventListener('pointerover', (event) => {
  pending = event.pointerType === 'mouse' && !scrolling ? event.target as Element : null
  activateSoon()
})
addEventListener('scroll', () => {
  scrolling = true
  pending = null
  clearTimeout(hoverTimer)
  clearTimeout(scrollTimer)
  scrollTimer = window.setTimeout(() => {
    scrolling = false
    activateUnder(root.querySelector('.row:hover .thumb:hover') ?? root.querySelector('.row:hover'))
  }, SCROLL_REST)
}, { passive: true })
root.addEventListener('focusin', (event) => {
  const target = event.target as HTMLElement
  const row = target.closest<HTMLElement>('.row')
  if (row) activate(row, target.closest<HTMLElement>('.thumb') ?? undefined)
})

root.querySelector('nav[aria-label^="Filter"]')?.addEventListener('click', () => {
  root.style.setProperty('--bar-top', `${Math.max(0, bar.getBoundingClientRect().top)}px`)
})
for (const [place, row] of rows.entries()) row.addEventListener('click', () => rememberPlace(place))
query?.addEventListener('input', applyFilter)
addEventListener('hashchange', () => {
  if (query) query.value = ''
  markCurrentFilter()
  applyFilter()
})
addEventListener('resize', fitExcerpt)
document.fonts.ready.then(fitExcerpt)

thumbs(firstRow)[0]?.classList.add('is-active')
markCurrentFilter()
applyFilter()

const place = rememberedPlace()
if (place !== undefined && wide.matches && rows[place]?.checkVisibility()) mainLink(rows[place]).focus({ preventScroll: true })
