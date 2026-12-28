const root = document.documentElement
const pageInk = root.style.cssText

export const wear = (ink = pageInk) => { root.style.cssText = ink }
