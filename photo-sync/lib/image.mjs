import readExif from 'exif-reader'
import sharp from 'sharp'

const WIDTHS = [480, 900, 1500]
const AI_WIDTH = 900

const two = number => String(number).padStart(2, '0')

function shutter(seconds) {
  if (!seconds || !Number.isFinite(seconds))
    return null
  return seconds >= 0.3 ? `${Math.round(seconds * 10) / 10}s` : `1/${Math.round(1 / seconds)}s`
}

function readBlock(exifBlock) {
  if (!exifBlock)
    return {}
  try {
    const { Image, Photo } = readExif(exifBlock)
    return { device: Image, shot: Photo }
  }
  catch (error) {
    return { exifProblem: `camera details are damaged (${error.message})` }
  }
}

function cameraDetails({ device, shot }) {
  device ??= {}
  shot ??= {}
  const taken = shot.DateTimeOriginal instanceof Date && shot.DateTimeOriginal.getUTCFullYear() >= 1990 ? shot.DateTimeOriginal : null
  const iso = [shot.ISOSpeedRatings, shot.PhotographicSensitivity].flat().find(Boolean)
  return {
    date: taken && `${taken.getUTCFullYear()}.${two(taken.getUTCMonth() + 1)}.${two(taken.getUTCDate())}`,
    time: taken && `${two(taken.getUTCHours())}:${two(taken.getUTCMinutes())}`,
    camera: device.Model?.replaceAll('\0', '').replace(/\s*\(.*\)$/, '').trim() || null,
    focal: shot.FocalLengthIn35mmFilm ? `${shot.FocalLengthIn35mmFilm}mm` : null,
    aperture: shot.FNumber ? `f/${Math.round(shot.FNumber * 10) / 10}` : null,
    shutter: shutter(shot.ExposureTime),
    iso: iso ? `ISO${iso}` : null,
  }
}

export async function prepare(bytes) {
  const { exifProblem, ...block } = readBlock((await sharp(bytes).metadata()).exif)
  const upright = sharp(bytes).rotate()
  const { data, info } = await upright.clone().resize({ width: WIDTHS.at(-1), withoutEnlargement: true }).toColourspace('srgb').png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true })
  const widths = WIDTHS.filter(width => width < info.width).concat(info.width)

  const copies = await Promise.all(widths.map(async width => ({
    width,
    webp: await sharp(data).resize({ width }).webp({ quality: 80 }).toBuffer(),
  })))
  const blur = await sharp(data).resize({ width: 16 }).webp({ quality: 40 }).toBuffer()
  const pixel = await sharp(data).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer()

  return {
    exifProblem,
    copies,
    forAi: await sharp(data).resize({ width: AI_WIDTH, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer(),
    details: {
      width: info.width,
      height: info.height,
      lqip: `data:image/webp;base64,${blur.toString('base64')}`,
      average: `#${pixel.toString('hex').slice(0, 6)}`,
      ...cameraDetails(block),
    },
  }
}
