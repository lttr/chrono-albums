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
