import type { APIContext } from 'astro'
import rss from '@astrojs/rss'
import { site as info } from '@/data/site'
import { getPosts } from '@/lib/posts'

export async function GET({ site }: APIContext) {
  const posts = await getPosts()
  return rss({
    title: info.title,
    description: info.description,
    site: site!,
    items: posts.map(post => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: new Date(post.data.date),
      link: `/posts/${post.id}/`,
    })),
  })
}
