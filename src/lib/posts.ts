import { getCollection } from 'astro:content'

export async function getPosts(category?: string) {
  const posts = await getCollection('blog', post => post.data.draft !== true && (!category || post.id.startsWith(`${category}/`)))
  return posts.sort((a, b) => new Date(b.data.date).getTime() - new Date(a.data.date).getTime())
}
