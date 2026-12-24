import sharp from "sharp"
import {
  FULL_PHOTO,
  ORIGINAL_PHOTO,
  THUMB_PHOTO,
} from "~~/shared/constants/photoFormat"
import { MAX_IMAGE_SIZE_BYTES } from "~~/shared/types/media"

export interface ImageVariants {
  original: Buffer // the input if it fits ORIGINAL_PHOTO, else JPEG
  full: Buffer // FULL_PHOTO, progressive JPEG (mozjpeg)
  thumbnail: Buffer // THUMB_PHOTO, WebP
  lqip: string // 20px, base64 data URI
}

export interface VariantMetadata {
  width: number
  height: number
}

export interface GenerateVariantsResult {
  variants: ImageVariants
  metadata: VariantMetadata
}

export async function generateVariants(
  input: Buffer,
): Promise<GenerateVariantsResult> {
  const inputMeta = await sharp(input).metadata()
  const { maxSide } = ORIGINAL_PHOTO
  const fitsOriginal =
    input.length <= MAX_IMAGE_SIZE_BYTES &&
    inputMeta.format === "jpeg" &&
    Math.max(inputMeta.width, inputMeta.height) <= maxSide

  // Each variant comes from the input, so none is encoded twice
  const [original, full, thumbnail, lqipBuffer] = await Promise.all([
    // Unchanged, even when EXIF says to rotate it: browsers follow that
    fitsOriginal
      ? input
      : resized(input, maxSide)
          .keepExif()
          .keepIccProfile()
          .jpeg({ quality: ORIGINAL_PHOTO.quality })
          .toBuffer(),

    resized(input, FULL_PHOTO.maxSide)
      .jpeg({ quality: FULL_PHOTO.quality, progressive: true, mozjpeg: true })
      .toBuffer(),

    resized(input, THUMB_PHOTO.maxSide)
      .webp({ quality: THUMB_PHOTO.quality })
      .toBuffer(),

    // LQIP: 20px, JPEG quality 60
    sharp(input).resize(20).rotate().jpeg({ quality: 60 }).toBuffer(),
  ])

  // Width and height as displayed, after the EXIF rotation
  const { autoOrient } = await sharp(original).metadata()

  const lqip = `data:image/jpeg;base64,${lqipBuffer.toString("base64")}`

  return {
    variants: {
      original,
      full,
      thumbnail,
      lqip,
    },
    metadata: { width: autoOrient.width, height: autoOrient.height },
  }
}

function resized(input: Buffer, maxSide: number) {
  return sharp(input)
    .resize(maxSide, maxSide, { fit: "inside", withoutEnlargement: true })
    .rotate()
}
