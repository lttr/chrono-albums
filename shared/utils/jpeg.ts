const ORIENTATION_TAG = 0x0112
const EXIF_HEADER = "Exif\0\0"
const ICC_HEADER = "ICC_PROFILE\0"
// A JPEG segment holds 65533 bytes, the ICC header takes 14 of them
const MAX_SEGMENT = 65_533
const ICC_CHUNK = 65_519

export interface JpegInfo {
  /** Stored size, before the EXIF rotation */
  width: number
  height: number
  /** 3 for color, 1 for grayscale, 4 for CMYK */
  components: number
  exif?: Uint8Array
  icc?: Uint8Array
}

/** Read the size, EXIF and color profile, without decoding the pixels. */
export function readJpegInfo(jpeg: Uint8Array): JpegInfo | undefined {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    return undefined
  }
  const view = new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength)
  const iccChunks: { index: number; data: Uint8Array }[] = []
  let exif: Uint8Array | undefined
  let at = 2
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff) {
    const marker = view.getUint8(at + 1)
    if (marker === 0xff) {
      // Padding before a marker
      at += 1
      continue
    }
    const end = at + 2 + view.getUint16(at + 2)
    const content = jpeg.subarray(at + 4, end)
    if (isFrameHeader(marker) && content.length >= 6) {
      return {
        height: view.getUint16(at + 5),
        width: view.getUint16(at + 7),
        components: view.getUint8(at + 9),
        exif,
        icc: joinIcc(iccChunks),
      }
    }
    if (marker === 0xe1 && !exif && startsWith(content, EXIF_HEADER)) {
      exif = content
    } else if (marker === 0xe2 && startsWith(content, ICC_HEADER)) {
      iccChunks.push({ index: content[12] ?? 0, data: content.subarray(14) })
    }
    at = end
  }
  return undefined
}

function isFrameHeader(marker: number) {
  return (
    marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
  )
}

function joinIcc(chunks: { index: number; data: Uint8Array }[]) {
  if (chunks.length === 0) {
    return undefined
  }
  return concat(
    chunks.toSorted((a, b) => a.index - b.index).map(({ data }) => data),
  )
}

/**
 * Put metadata into a JPEG that lacks it. The pixels keep their numbers, while
 * sharp would convert them to the profile it adds.
 */
export function embedMetadata(
  jpeg: Uint8Array,
  { exif, icc }: { exif?: Uint8Array; icc?: Uint8Array },
): Uint8Array<ArrayBuffer> {
  const segments: Uint8Array[] = []
  // EXIF can't be split, so one that is too long is left out
  if (exif && exif.length <= MAX_SEGMENT) {
    segments.push(segment(0xe1, exif))
  }
  if (icc) {
    const count = Math.ceil(icc.length / ICC_CHUNK)
    for (let i = 0; i < count; i++) {
      const header = new Uint8Array([...bytes(ICC_HEADER), i + 1, count])
      const chunk = icc.subarray(i * ICC_CHUNK, (i + 1) * ICC_CHUNK)
      segments.push(segment(0xe2, concat([header, chunk])))
    }
  }
  return concat([jpeg.subarray(0, 2), ...segments, jpeg.subarray(2)])
}

function segment(marker: number, content: Uint8Array) {
  const length = content.length + 2
  return concat([
    new Uint8Array([0xff, marker, length >> 8, length & 0xff]),
    content,
  ])
}

/**
 * The same EXIF with the orientation set to upright, for pixels that a decoder
 * has already turned.
 */
export function uprightExif(source: Uint8Array): Uint8Array {
  const exif = concat([source])
  if (exif.length < 14) {
    return exif
  }
  // After the header comes a TIFF: byte order, 42, offset of the tags
  const tiff = new DataView(exif.buffer, 6)
  const little = tiff.getUint16(0) === 0x4949
  const start = tiff.getUint32(4, little)
  if (start + 2 > tiff.byteLength) {
    return exif
  }
  const count = tiff.getUint16(start, little)
  for (let i = 0; i < count; i++) {
    const entry = start + 2 + i * 12
    if (entry + 12 > tiff.byteLength) {
      break
    }
    if (tiff.getUint16(entry, little) === ORIENTATION_TAG) {
      tiff.setUint16(entry + 8, 1, little)
    }
  }
  return exif
}

function bytes(text: string) {
  return Uint8Array.from(text, (char) => char.charCodeAt(0))
}

function startsWith(data: Uint8Array, text: string) {
  return bytes(text).every((byte, i) => data[i] === byte)
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let at = 0
  for (const part of parts) {
    result.set(part, at)
    at += part.length
  }
  return result
}
