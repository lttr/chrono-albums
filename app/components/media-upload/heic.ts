export async function convertHeicToJpeg(file: Blob): Promise<Blob> {
  const { default: heic2any } = await import("heic2any")
  let jpegBlob
  try {
    const blobs = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.92,
    })
    jpegBlob = Array.isArray(blobs) ? blobs[0] : blobs
  } catch (error) {
    if (error instanceof Error) {
      console.error("Error converting HEIC to JPEG:", error.message)
    }
  }
  if (!jpegBlob) {
    throw new Error("Conversion failed")
  }
  return jpegBlob
}

/** Whether the file is a HEIC photo. Some browsers give it no MIME type. */
export function isHeic(file: File): boolean {
  return /^image\/hei[cf]$/.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

/** The same file, with the MIME type the browser may have left out. */
export function withHeicType(file: File): File {
  if (file.type || !isHeic(file)) {
    return file
  }
  return new File([file], file.name, {
    type: "image/heic",
    lastModified: file.lastModified,
  })
}
