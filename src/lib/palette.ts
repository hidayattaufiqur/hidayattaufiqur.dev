import sharp from 'sharp'
import { contrast, fromRgb, toHex, type Oklch } from '@/lib/oklch'
import type { Photo } from '@/lib/photos'

const HUE_REACH = 20
const MIN_COLOURED = 0.04
const MIN_CONTRAST = 3.6
/** Photos whose subject is too small to win by area: the red cloud loses to the brown sky around it. */
const CHOSEN_SIGNAL: Record<string, string> = { 'framed-cloud': '#ee3a3f' }

const apart = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180)
const inkOf = (colours: Record<string, string>) => Object.entries(colours).map(([name, value]) => `--${name}: ${value}`).join('; ')

/** The hue that covers most of the photo, counting vivid pixels for more. A photo without real colour gives a grey. */
async function mainColour(photo: Photo) {
  const { data } = await sharp(`public${photo.srcset[0].src}`).resize(72, 72, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const pixels = Array.from({ length: data.length / 3 }, (_, i) => fromRgb(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]))
  const coloured = pixels.filter(({ l, c }) => c > 0.035 && l > 0.2)
  if (coloured.length < pixels.length * MIN_COLOURED) return { h: 0, c: 0 }

  const near = (hue: number) => coloured.filter(({ h }) => apart(h, hue) <= HUE_REACH)
  const weight = (group: Oklch[]) => group.reduce((sum, { c }) => sum + c, 0)
  const main = Array.from({ length: 36 }, (_, i) => near(i * 10)).reduce((best, group) => weight(group) > weight(best) ? group : best)
  const sum = (part: (radians: number) => number) => main.reduce((total, { h, c }) => total + c * part(h * Math.PI / 180), 0)
  const strengths = main.map(({ c }) => c).sort((a, b) => a - b)
  return { h: (Math.atan2(sum(Math.sin), sum(Math.cos)) * 180 / Math.PI + 360) % 360, c: strengths[Math.floor(strengths.length * 0.8)] }
}

/** Yellow and orange turn brown when dark, blue turns pale when light, so each hue has its own best lightness. */
const signalLightness = (hue: number) => 0.56 + 0.16 * Math.max(0, Math.cos((hue - 80) * Math.PI / 180))

async function coloursOf(photo: Photo) {
  const { h, c } = await mainColour(photo)
  const tint = Math.min(1, c / 0.1)
  const ground = toHex({ l: 0.155, c: 0.018 * tint, h })
  let l = c ? signalLightness(h) : 0.75
  const signal = () => toHex({ l, c: c && Math.min(0.2, Math.max(0.1, c * 1.5)), h })
  while (contrast(signal(), ground) < MIN_CONTRAST) l += 0.01
  return { signal: CHOSEN_SIGNAL[photo.slug] ?? signal(), ground, raised: toHex({ l: 0.195, c: 0.022 * tint, h }), line: toHex({ l: 0.275, c: 0.03 * tint, h }) }
}

const known = new Map<string, Promise<string>>()
/** The page colours that belong to a photo, as inline CSS. */
export function inkFrom(photo: Photo) {
  if (!known.has(photo.slug)) known.set(photo.slug, coloursOf(photo).then(inkOf))
  return known.get(photo.slug)!
}

