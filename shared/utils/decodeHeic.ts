/* oxlint-disable no-underscore-dangle -- libheif names its raw functions so */
// oxlint-disable-next-line typescript/triple-slash-reference -- the tests' tsconfig finds the types only this way
/// <reference path="../types/libheif-js.d.ts" />
import libheif from "libheif-js/wasm-bundle.js"

export interface DecodedPhoto {
  /** RGBA, in the colors of the ICC profile */
  data: Uint8ClampedArray<ArrayBuffer>
  width: number
  height: number
  exif?: Uint8Array
  icc?: Uint8Array
}

// A result struct of libheif: code, subcode and the address of a message
const ERROR_SIZE = 12
const EXIF_TYPE = "Exif"

/** Decode the main image of a HEIC, upright, and read its metadata. */
export async function decodeHeic(file: Uint8Array): Promise<DecodedPhoto> {
  const decoder = new libheif.HeifDecoder()
  const images = decoder.decode(file)
  try {
    const image = images.find((item) => item.is_primary()) ?? images[0]
    if (!image) {
      throw new Error("The HEIC has no image")
    }
    const width = image.get_width()
    const height = image.get_height()
    const handle = image.handle.$$.ptr
    const exif = readExif(handle)
    const icc = readIcc(handle)
    const data = new Uint8ClampedArray(width * height * 4)
    await new Promise<void>((resolve, reject) => {
      image.display({ data, width, height }, (result) => {
        if (result) {
          resolve()
        } else {
          reject(new Error("The HEIC can't be decoded"))
        }
      })
    })
    return { data, width, height, exif, icc }
  } finally {
    // WebAssembly memory isn't garbage collected
    for (const image of images) {
      image.free()
    }
    if (decoder.decoder) {
      libheif.heif_context_free(decoder.decoder)
      decoder.decoder = null
    }
  }
}

function readIcc(handle: number) {
  const size = libheif._heif_image_handle_get_raw_color_profile_size(handle)
  return readBytes(size, (error, target) => {
    libheif._heif_image_handle_get_raw_color_profile(error, handle, target)
  })
}

function readExif(handle: number): Uint8Array | undefined {
  const typeName = new TextEncoder().encode(`${EXIF_TYPE}\0`)
  const type = libheif._malloc(typeName.length)
  const idAddress = libheif._malloc(4)
  let id: number
  try {
    libheif.HEAPU8.set(typeName, type)
    const found = libheif._heif_image_handle_get_list_of_metadata_block_IDs(
      handle,
      type,
      idAddress,
      1,
    )
    if (found === 0) {
      return undefined
    }
    id = libheif.HEAPU32[idAddress >> 2]!
  } finally {
    libheif._free(type)
    libheif._free(idAddress)
  }
  const size = libheif._heif_image_handle_get_metadata_size(handle, id)
  const block = readBytes(size, (error, target) => {
    libheif._heif_image_handle_get_metadata(error, handle, id, target)
  })
  if (!block || block.length < 4) {
    return undefined
  }
  // The block starts with the length of what comes before the TIFF data
  const tiff = block.subarray(4 + new DataView(block.buffer).getUint32(0))
  const exif = new Uint8Array(6 + tiff.length)
  exif.set(new TextEncoder().encode("Exif\0\0"))
  exif.set(tiff, 6)
  return exif
}

/** Let libheif write bytes into its memory and copy them out. */
function readBytes(
  size: number,
  write: (error: number, target: number) => void,
): Uint8Array<ArrayBuffer> | undefined {
  if (size === 0) {
    return undefined
  }
  const error = libheif._malloc(ERROR_SIZE)
  const target = libheif._malloc(size)
  try {
    write(error, target)
    return libheif.HEAPU32[error >> 2] === 0
      ? new Uint8Array(libheif.HEAPU8.subarray(target, target + size))
      : undefined
  } finally {
    libheif._free(error)
    libheif._free(target)
  }
}
