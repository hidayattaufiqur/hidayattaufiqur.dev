import type { APIContext } from 'astro'
import sharp from 'sharp'
import { photos, type Photo } from '@/lib/photos'

const WIDTH = 240

export const getStaticPaths = () => photos.map(photo => ({ params: { slug: photo.slug }, props: { photo } }))

export async function GET({ props }: APIContext<{ photo: Photo }>) {
  const thumb = await sharp(`public${props.photo.srcset[0].src}`).resize({ width: WIDTH }).webp({ quality: 74 }).toBuffer()
  return new Response(new Uint8Array(thumb), { headers: { 'content-type': 'image/webp' } })
}
