import { getCollection } from 'astro:content'
import { exposure, photo, photos, type Photo } from '@/lib/photos'
import { getPosts } from '@/lib/posts'
import { projectData } from '@/data/projects'

export interface PhotoEntry { kind: 'photo', date: string | null, photos: Photo[], albums: string }
export interface TextEntry {
  kind: 'project' | 'writing'
  date: string
  title: string
  description: string
  href: string
  paragraphs: string[]
  facts: string[]
  tags: string[]
  links: { text: string, href: string }[]
  stack: { name: string, value: string }[]
}
export type Entry = PhotoEntry | TextEntry

const KEPT_IN_THEIR_ALBUM = ['hey-mango', 'six-frame-grid', 'thin-crescent']

export const dotted = (date: string) => {
  const day = new Date(date)
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('.')
}
export const yearOf = (entry: Entry) => entry.date?.slice(0, 4) ?? 'no date in file'
export const withSlash = (href: string) => /^\/[^.]*[^/.]$/.test(href) ? `${href}/` : href
export const photoHref = (p: Photo) => `/photography/${p.album}/#${p.slug}`

const newestFirst = (a: string | null, b: string | null) => (b ?? '').localeCompare(a ?? '')
const takenAt = (p: Photo) => [p.date, p.date && p.time].filter(Boolean).join(' ')
export const photosNewestFirst = [...photos].sort((a, b) => newestFirst(takenAt(a), takenAt(b)))

/** Opens the home page and colours every page without a photo of its own. */
export const sitePhoto = photo('lamp-loudspeakers')

const isParagraph = (block: string) => !/^(#|- |---|[>|!`<]|\d+\. )/.test(block)
const asPlainText = (block: string) => block
  .replace(/(?<!<br>)\n/g, ' ')
  .replaceAll('<br>', '')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/(?<=\s|^)_(.+?)_(?=\W|$)/g, '$1')
  .replace(/[*`]/g, '')

/** The first section that opens with prose, up to its first list, quote, image or code. A text without sections gives only its first paragraph. */
export function openingParagraphs(markdown: string) {
  const blocks = markdown.replaceAll('\r\n', '\n').trim().split(/\n\s*\n|(?<=^#{2,4} .+)\n/m).map(block => block.trim()).filter(Boolean)
  const isHeading = (block: string) => /^#{2,4} /.test(block)
  if (!blocks.some(isHeading)) return [asPlainText(blocks[0])]
  const start = blocks.findIndex((block, index) => isParagraph(block) && index > 0 && isHeading(blocks[index - 1]))
  if (start < 0) return []
  const section = blocks.slice(start)
  const end = section.findIndex(block => !isParagraph(block))
  return section.slice(0, end < 0 ? undefined : end).map(asPlainText)
}

/** The case study's own Stack list, each value up to its first aside. */
export function stackFacts(markdown: string) {
  const section = markdown.replaceAll('\r\n', '\n').match(/^### Stack\n+((?:- .+\n?)+)/m)?.[1] ?? ''
  return [...section.matchAll(/^- \*\*(.+?):\*\* (.+)$/gm)].map(([, name, value]) => ({ name, value: value.split(/ \(| — /)[0].replaceAll('`', '') }))
}

const projectTexts = new Map(projectData.flatMap(group => group.projects).map(p => [p.href, p]))

function photoEntries(): PhotoEntry[] {
  const groups = Map.groupBy(photosNewestFirst.filter(p => !KEPT_IN_THEIR_ALBUM.includes(p.slug)), p => p.date ?? p.album)
  return [...groups.values()].map(group => ({
    kind: 'photo',
    date: group[0].date,
    photos: group.toSorted((a, b) => Number(b === sitePhoto) - Number(a === sitePhoto)),
    albums: [...new Set(group.map(p => p.albumName))].join(', '),
  }))
}

export async function getProjects() {
  return (await getCollection('projects')).map(({ id, data, body }) => ({
    id,
    kind: 'project' as const,
    date: dotted(data.date!),
    title: projectTexts.get(`/projects/${id}`)?.text ?? data.title,
    description: projectTexts.get(`/projects/${id}`)?.description ?? data.description ?? '',
    href: `/projects/${id}/`,
    paragraphs: openingParagraphs(body ?? ''),
    facts: [],
    tags: data.tags ?? [],
    links: (data.links ?? []).map(({ text, href }) => ({ text, href: withSlash(href) })),
    stack: stackFacts(body ?? ''),
  })).sort((a, b) => newestFirst(a.date, b.date))
}

export async function getWriting(category?: string) {
  return (await getPosts(category)).map(({ id, data, body }) => ({
    id,
    kind: 'writing' as const,
    date: dotted(data.date),
    title: data.title,
    description: data.description ?? '',
    href: `/posts/${id}/`,
    paragraphs: openingParagraphs(body ?? ''),
    facts: data.duration ? [data.duration] : [],
    tags: data.tag?.split(',').map(tag => tag.trim()) ?? [],
    links: [],
    stack: [],
  }))
}

export const isOpening = (entry: Entry): entry is PhotoEntry => entry.kind === 'photo' && entry.photos[0] === sitePhoto

export const byYear = (entries: Entry[]) => [...Map.groupBy([...entries].sort((a, b) => newestFirst(a.date, b.date)), yearOf)]
export const getEverything = async () => [...await getProjects(), ...await getWriting(), ...photoEntries()]

export const searchText = (entry: Entry) => (entry.kind === 'photo'
  ? ['photo', entry.date, ...entry.photos.flatMap(p => [p.albumName, p.alt, p.camera, exposure(p)])]
  : [entry.kind, entry.date, entry.title, entry.description, ...entry.tags]
).filter(Boolean).join(' ').toLowerCase()
