const isAnimated = async (image: Blob) => new TextDecoder('latin1').decode(await image.slice(0, 64).arrayBuffer()).includes('ANIM')

async function hold(image: HTMLImageElement) {
  const file = await (await fetch(image.currentSrc || image.src)).blob()
  if (!await isAnimated(file)) return
  const frame = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = frame.width
  canvas.height = frame.height
  canvas.getContext('2d')!.drawImage(frame, 0, 0)
  image.removeAttribute('srcset')
  image.src = canvas.toDataURL('image/webp')
}

if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelectorAll<HTMLImageElement>('.prose img').forEach(hold)
