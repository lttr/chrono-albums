import Compressor from "compressorjs"
import { ORIGINAL_PHOTO } from "~~/shared/constants/photoFormat"

/**
 * Shrink a JPEG over the size limit. One that fits is returned unchanged: the
 * canvas would lose quality, and its colors outside sRGB.
 */
export async function shrinkJpeg(
  jpegBlob: Blob,
  dimensions: { width: number; height: number } | undefined,
): Promise<Blob> {
  if (
    dimensions &&
    Math.max(dimensions.width, dimensions.height) <= ORIGINAL_PHOTO.maxSide
  ) {
    return jpegBlob
  }

  return new Promise((resolve, reject) => {
    // oxlint-disable-next-line no-new -- compressorjs does its work in the constructor
    new Compressor(jpegBlob, {
      quality: ORIGINAL_PHOTO.quality / 100,
      retainExif: true,
      maxWidth: ORIGINAL_PHOTO.maxSide,
      maxHeight: ORIGINAL_PHOTO.maxSide,
      mimeType: "image/jpeg",

      success(result) {
        resolve(result)
      },
      error(err) {
        console.error(err.message)
        reject(err)
      },
    })
  })
}
