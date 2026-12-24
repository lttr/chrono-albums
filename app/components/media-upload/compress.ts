import Compressor from "compressorjs"
import { ORIGINAL_PHOTO } from "~~/shared/constants/photoFormat"

export async function compressJpeg(jpegBlob: Blob): Promise<Blob> {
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
