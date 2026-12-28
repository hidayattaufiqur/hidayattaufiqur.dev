import { bind, rememberedPlace, rememberPlace } from '@/scripts/keys'

/** Steps the focus through every link marked data-walk: h and l one by one, j and k down and up. */
const links = [...document.querySelectorAll<HTMLElement>('[data-walk]')]
const focused = () => links.indexOf(document.activeElement as HTMLElement)
const box = (index: number) => links[index].getBoundingClientRect()
const firstInView = () => Math.max(0, links.findIndex(link => link.getBoundingClientRect().top >= 0))

function focusAt(index: number) {
  links[index]?.focus({ preventScroll: true })
  links[index]?.scrollIntoView({ block: 'nearest' })
}

const step = (by: number) => focusAt(focused() < 0 ? firstInView() : focused() + by)

/** Goes to the closest link in the next line, because photos stand side by side. */
function stepLine(by: 1 | -1) {
  const from = focused()
  if (from < 0) return focusAt(firstInView())
  const { top, left, width } = box(from)
  const beyond = links.map((_, index) => index).filter(index => (box(index).top - top) * by > 4)
  if (!beyond.length) return
  const line = box(by > 0 ? beyond[0] : beyond.at(-1)!).top
  const distance = (index: number) => Math.abs(box(index).left + box(index).width / 2 - left - width / 2)
  focusAt(beyond.filter(index => Math.abs(box(index).top - line) < 4).reduce((best, index) => distance(index) < distance(best) ? index : best))
}

bind({ j: () => stepLine(1), k: () => stepLine(-1), l: () => step(1), h: () => step(-1) }, () => !document.querySelector('dialog[open]'))

links.forEach((link, index) => link.addEventListener('click', () => rememberPlace(index)))
const place = rememberedPlace()
if (place !== undefined && !location.hash) links[place]?.focus({ preventScroll: true })
