import { wear } from '@/scripts/ink'
import { bind, cameFromHere, goBack } from '@/scripts/keys'

const dialog = document.querySelector<HTMLDialogElement>('[data-viewer]')!
const photoSlot = dialog.querySelector<HTMLElement>('[data-viewer-photo]')!
const factsSlot = dialog.querySelector<HTMLElement>('[data-viewer-facts]')!
const position = dialog.querySelector<HTMLElement>('[data-position]')!
const announce = dialog.querySelector<HTMLElement>('[data-announce]')!
const line = document.querySelector<HTMLElement>('[data-exposure-line]')
const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-photo]')]
const SWIPE = 48

if (links.length < 2) for (const extra of [position, ...dialog.querySelectorAll<HTMLElement>('[data-step]')]) extra.hidden = true

let index = -1
let openedByClick = false

const template = (link: HTMLElement, name: string) => link.parentElement!.querySelector<HTMLTemplateElement>(`template[data-${name}]`)!
const copy = (link: HTMLElement, name: string) => document.importNode(template(link, name).content, true)

function show(next: number) {
  index = (next + links.length) % links.length
  const content = copy(links[index], 'view')
  photoSlot.replaceChildren(content.querySelector('img')!)
  factsSlot.replaceChildren(content.querySelector('table')!)
  position.textContent = `${index + 1} / ${links.length}`
  announce.textContent = photoSlot.querySelector('img')!.alt
  dialog.scrollTop = 0
  wear(links[index].parentElement!.dataset.ink)
  if (!dialog.open) { dialog.showModal(); dialog.focus() }
  for (const near of [index + 1, index - 1]) copy(links[(near + links.length) % links.length], 'view')
}

function step(by: number) {
  show(index + by)
  history.replaceState(history.state, '', `#${links[index].dataset.photo}`)
}

const indexFromAddress = () => links.findIndex(link => link.dataset.photo === decodeURIComponent(location.hash.slice(1)))
const withoutHash = () => location.pathname + location.search

function syncWithAddress() {
  const wanted = indexFromAddress()
  if (wanted >= 0) show(wanted)
  else if (dialog.open) dialog.close()
}

links.forEach((link, at) => link.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return
  event.preventDefault()
  openedByClick = true
  history.pushState({ viewer: true }, '', `#${link.dataset.photo}`)
  show(at)
}))

function returnToPhoto() {
  links[index].focus({ preventScroll: true })
  links[index].scrollIntoView({ block: 'nearest' })
}

dialog.addEventListener('close', () => {
  wear()
  returnToPhoto()
  if (!location.hash) return
  if (openedByClick) history.back()
  else history.replaceState(null, '', withoutHash())
  openedByClick = false
})

const forward = () => step(1)
const backward = () => step(-1)
const leave = () => openedByClick || !cameFromHere() ? dialog.close() : goBack()
bind({ l: forward, j: forward, ArrowRight: forward, h: backward, k: backward, ArrowLeft: backward, Backspace: leave, H: leave }, () => dialog.open && !document.querySelector('[data-help][open]'))
dialog.addEventListener('click', (event) => {
  const target = event.target as HTMLElement
  if (target.dataset.step) step(Number(target.dataset.step))
  else if (target.closest('[data-close]') || target === photoSlot || target === dialog) dialog.close()
})

let touch: Touch | null = null
const travel = (to: Touch) => ({ across: to.clientX - touch!.clientX, down: to.clientY - touch!.clientY })
photoSlot.addEventListener('touchstart', (event) => { touch = event.touches.length === 1 ? event.touches[0] : null }, { passive: true })
photoSlot.addEventListener('touchmove', (event) => {
  if (!touch || !event.cancelable) return
  const { across, down } = travel(event.touches[0])
  if (Math.abs(across) > Math.abs(down)) event.preventDefault()
}, { passive: false })
photoSlot.addEventListener('touchend', (event) => {
  if (!touch) return
  const { across, down } = travel(event.changedTouches[0])
  if (Math.abs(across) > SWIPE && Math.abs(across) > 2 * Math.abs(down)) step(across < 0 ? 1 : -1)
}, { passive: true })

if (line) {
  for (const link of links)
    for (const type of ['pointerenter', 'focus'])
      link.addEventListener(type, () => line.replaceChildren(copy(link, 'caption')))
}

addEventListener('popstate', () => {
  openedByClick = Boolean(history.state?.viewer)
  syncWithAddress()
  // The browser restores the old scroll position after popstate, which can leave the focused photo off screen.
  if (!dialog.open && index >= 0) requestAnimationFrame(returnToPhoto)
})
// Following the #photo in the address moves the focus out of the dialog once the page has loaded.
addEventListener('load', () => { if (dialog.open) dialog.focus() })
syncWithAddress()
