import decodeJpeg from "@jsquash/jpeg/decode"
import encodeJpeg from "@jsquash/jpeg/encode"
import resize from "@jsquash/resize"
import { ORIGINAL_PHOTO } from "~~/shared/constants/photoFormat"
import { MAX_IMAGE_SIZE_BYTES } from "~~/shared/types/media"
import type { DecodedPhoto } from "~~/shared/utils/decodeHeic"
import { embedMetadata, readJpegInfo, uprightExif } from "~~/shared/utils/jpeg"

const { maxSide, quality } = ORIGINAL_PHOTO

/**
 * Make a JPEG that fits ORIGINAL_PHOTO, with the EXIF and colors of the photo.
 * No canvas is involved, so the result is the same in every browser. Returns
 * undefined if the photo should be uploaded as it is.
 */
export async function convertPhoto(
  file: Uint8Array<ArrayBuffer>,
  isHeic: boolean,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (isHeic) {
    // Loaded only when needed, it's the biggest part
    const { decodeHeic } = await import("~~/shared/utils/decodeHeic")
    const photo = await decodeHeic(file)
    return encode({ ...photo, exif: photo.exif && uprightExif(photo.exif) })
  }

  const info = readJpegInfo(file)
  // The server handles the rare grayscale and CMYK photos
  if (!info || info.components !== 3) {
    return undefined
  }
  const fits = Math.max(info.width, info.height) <= maxSide
  if (fits && file.length <= MAX_IMAGE_SIZE_BYTES) {
    return undefined
  }
  // The pixels stay turned as they are, and so does the EXIF
  const { data, width, height } = await decodeJpeg(file.buffer)
  const { exif, icc } = info
  const jpeg = await encode({
    data: new Uint8ClampedArray(data),
    width,
    height,
    exif,
    icc,
  })
  // Not worth another lossy step in the browser if it saves no upload
  return jpeg.length < file.length ? jpeg : undefined
}

async function encode({ data, width, height, exif, icc }: DecodedPhoto) {
  let image = new ImageData(data, width, height)
  const scale = maxSide / Math.max(width, height)
  if (scale < 1) {
    image = await resize(image, {
      width: Math.round(width * scale),
      height: Math.round(height * scale),
      method: "lanczos3",
      premultiply: false,
      // Like sharp on the server
      linearRGB: false,
    })
  }
  const jpeg = await encodeJpeg(image, {
    quality,
    // 4:2:0, like sharp on the server
    auto_subsample: false,
    chroma_subsample: 2,
  })
  return embedMetadata(new Uint8Array(jpeg), { exif, icc })
}
