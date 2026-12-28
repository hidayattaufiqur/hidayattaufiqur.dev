/** Returning false passes the key on to the layer below. */
type Action = () => unknown
interface Layer { keys: Record<string, Action>, active: () => boolean }

const PREFIX = 'g'
const PREFIX_WAIT = 1000
const LINE = 90
const layers: Layer[] = []
const help = document.querySelector<HTMLDialogElement>('[data-help]')!
const still = matchMedia('(prefers-reduced-motion: reduce)')

/** The latest layer is asked first. */
export const bind = (keys: Layer['keys'], active: Layer['active'] = () => true) => { layers.unshift({ keys, active }) }

let repeating = false
const behavior = (): ScrollBehavior => repeating || still.matches ? 'instant' : 'smooth'
const scrollBy = (top: number) => window.scrollBy({ top, behavior: behavior() })
export const scrollTo = (top: number) => window.scrollTo({ top, behavior: behavior() })

const PARENTS: [string, string][] = [['/posts/', '/blog/'], ['/projects/', '/projects/'], ['/photography/', '/photography/'], ['/blog/', '/blog/']]
const parent = () => PARENTS.find(([start, up]) => location.pathname.startsWith(start) && location.pathname !== up)?.[1] ?? '/'
export const cameFromHere = () => document.referrer.startsWith(`${location.origin}/`) && history.length > 1
export function goBack() {
  if (cameFromHere()) history.back()
  else if (location.pathname !== '/') location.assign(parent())
}

const noDialog = () => !document.querySelector('dialog[open]')
const toggleHelp = () => help.open ? help.close() : help.showModal()

bind({
  j: () => scrollBy(LINE),
  k: () => scrollBy(-LINE),
  d: () => scrollBy(innerHeight / 2),
  u: () => scrollBy(-innerHeight / 2),
  G: () => scrollTo(document.documentElement.scrollHeight),
  'g g': () => scrollTo(0),
  Backspace: goBack,
  H: goBack,
  L: () => history.forward(),
  ...Object.fromEntries([...help.querySelectorAll<HTMLAnchorElement>('a[data-go]')].map(link => [`${PREFIX} ${link.dataset.go}`, () => location.assign(link.href)])),
}, noDialog)
bind({ '?': toggleHelp })
bind({ Backspace: toggleHelp }, () => help.open)

help.addEventListener('click', event => event.target === help && help.close())
document.querySelector('[data-open-help]')?.addEventListener('click', toggleHelp)

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
let prefixedAt = -Infinity

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || isTyping(event.target)) return
  const prefixed = event.timeStamp - prefixedAt < PREFIX_WAIT
  if (event.key !== 'Shift') prefixedAt = -Infinity
  if (event.key === PREFIX && !prefixed) { prefixedAt = event.timeStamp; return }
  const key = prefixed ? `${PREFIX} ${event.key}` : event.key
  repeating = event.repeat
  if (layers.some(({ keys, active }) => Object.hasOwn(keys, key) && active() && keys[key]() !== false)) event.preventDefault()
})

/** Lets "back" return to the row or link someone left from. */
export const rememberPlace = (place: number) => history.replaceState({ ...history.state, place }, '')
export const rememberedPlace = (): number | undefined => history.state?.place
