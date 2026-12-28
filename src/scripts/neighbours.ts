import { bind } from '@/scripts/keys'

const open = (selector: string) => () => document.querySelector<HTMLAnchorElement>(selector)?.click()
bind({ h: open('[data-previous]'), l: open('[data-next]') })
