import sharp from "sharp"
import { ORIGINAL_PHOTO } from "~~/shared/constants/photoFormat"
import { decodeHeic } from "~~/shared/utils/decodeHeic"
import { embedMetadata, uprightExif } from "~~/shared/utils/jpeg"

/**
 * Convert a HEIC to a JPEG that fits ORIGINAL_PHOTO, with its EXIF and color
 * profile. The web uploader does the same, so this is for browsers that fail.
 */
export async function heicToJpeg(file: Buffer): Promise<Buffer> {
  const { data, width, height, exif, icc } = await decodeHeic(file)
  const { maxSide, quality } = ORIGINAL_PHOTO
  const jpeg = await sharp(data, { raw: { width, height, channels: 4 } })
    .removeAlpha()
    .resize(maxSide, maxSide, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer()
  return Buffer.from(
    embedMetadata(jpeg, { exif: exif && uprightExif(exif), icc }),
  )
}
