import data from '@/data/photos.json'

export interface Photo {
  slug: string
  alt: string
  album: string
  albumName: string
  width: number
  height: number
  src: string
  srcset: { width: number, src: string }[]
  lqip: string
  average: string
  date: string | null
  time: string | null
  camera: string | null
  focal: string | null
  aperture: string | null
  shutter: string | null
  iso: string | null
  framed?: boolean
  veryDark?: boolean
  textOverlay?: boolean
  collage?: boolean
}

const plainAlt = (p: Photo) => ['Photo', p.albumName, p.date].filter(Boolean).join(', ')
export const photos = (data as Photo[]).map(p => ({ ...p, alt: p.alt || plainAlt(p) }))
export const albums = [...new Map(photos.map(p => [p.album, p.albumName])).entries()].map(([slug, name]) => ({ slug, name }))
export const photo = (slug: string) => {
  const found = photos.find(p => p.slug === slug)
  if (!found) throw new Error(`No photo with slug "${slug}" in src/data/photos.json`)
  return found
}
export const counted = (count: number) => `${count} ${count === 1 ? 'photo' : 'photos'}`
export const srcset = (p: Photo) => p.srcset.map(s => `${s.src} ${s.width}w`).join(', ')
/** The caption d9s burns into his own framed photos: date, then lens, aperture, shutter, ISO. */
export const exposure = (p: Photo) => [p.focal, p.aperture, p.shutter, p.iso].filter(Boolean).join(' ')
