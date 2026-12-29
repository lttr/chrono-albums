import { createHash, type Hash } from "node:crypto"
import * as ExifReader from "exifreader"
import type { GpsTags, PhotoExif } from "~~/shared/types/media"
import { pragueToUtc } from "~~/shared/utils/pragueTime"

// Node finds no named exports in this CommonJS package, only the default one,
// which its types don't have
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same module
const { load } = (
  "default" in ExifReader ? ExifReader.default : ExifReader
) as typeof ExifReader

/** Whether the bytes start like a JPEG, whatever the file name says. */
export function isJpeg(file: Buffer) {
  return file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff
}

/** Whether the bytes start like a HEIC, HEIF or AVIF photo. */
export function isHeif(file: Buffer) {
  return /^ftyp(hei|hev|mif1|msf1|avif)/.test(file.toString("latin1", 4, 12))
}

/** The type of an MP4 or QuickTime video, `undefined` for any other file. */
export function videoType(file: Buffer) {
  if (file.toString("latin1", 4, 8) !== "ftyp" || isHeif(file)) {
    return undefined
  }
  return file.toString("latin1", 8, 12) === "qt  "
    ? "video/quicktime"
    : "video/mp4"
}

/** The same file in the same album always gets the same UUID. */
export function photoId(albumId: string, file: Buffer) {
  return idFromHash(mediaHash(albumId).update(file))
}

/** Hash for `idFromHash`; add the content of the file to it. */
export function mediaHash(albumId: string) {
  return createHash("sha256").update(`${albumId}\0`)
}

export function idFromHash(content: Hash) {
  const hash = content.digest().subarray(0, 16)
  // Version 8 and the RFC 9562 variant
  hash[6] = (hash[6]! & 0x0f) | 0x80
  hash[8] = (hash[8]! & 0x3f) | 0x80
  return hash
    .toString("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
}

/** Date taken and GPS position, as far as the file has them. */
export function readPhotoExif(file: Buffer) {
  let tags: ExifReader.ExpandedTags
  try {
    tags = load(file, { expanded: true })
  } catch (error) {
    // Broken metadata is no reason to refuse a photo
    console.warn("Failed to read EXIF:", error)
    return { dateTaken: undefined, location: undefined }
  }
  return {
    dateTaken: parseExifDate(tags.exif?.DateTimeOriginal?.description),
    location: validLocation(tags.gps),
  }
}

/** What the app keeps about the stored original of a photo, for its record. */
export function describeOriginal(file: Buffer) {
  return {
    contentHash: createHash("sha256").update(file).digest("hex"),
    exif: readCameraExif(file),
  }
}

/** Camera and its settings, as far as the file has them. */
export function readCameraExif(file: Buffer): PhotoExif {
  let exif: ExifReader.ExpandedTags["exif"]
  try {
    exif = load(file, { expanded: true }).exif
  } catch {
    // `readPhotoExif` warns about it
    return {}
  }
  if (!exif) {
    return {}
  }
  const values: PhotoExif = {
    camera: cameraName(textOf(exif.Make), textOf(exif.Model)),
    lens: textOf(exif.LensModel),
    focalLength: positive(exif.FocalLength),
    focalLength35: positive(exif.FocalLengthIn35mmFilm),
    aperture: positive(exif.FNumber),
    exposureTime: positive(exif.ExposureTime),
    iso: positive(firstOf(exif.ISOSpeedRatings)),
  }
  // Without the empty ones, as JSON would keep them
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  )
}

interface ExifTag {
  value?: unknown
}

function textOf(tag: ExifTag | undefined) {
  const value: unknown = Array.isArray(tag?.value) ? tag.value[0] : tag?.value
  // Some cameras fill the rest of the field with zero bytes
  const clean =
    typeof value === "string" ? value.replace(/\0.*$/s, "").trim() : ""
  return clean || undefined
}

/** The tag with only its first value; some cameras repeat the ISO. */
function firstOf(tag: ExifTag | undefined): ExifTag {
  return { value: Array.isArray(tag?.value) ? tag.value[0] : tag?.value }
}

/** Number of a tag, which can be a fraction such as `[1, 125]`. */
function positive(tag: ExifTag | undefined) {
  const value: unknown = tag?.value
  const number = Array.isArray(value)
    ? value.length === 2
      ? Number(value[0]) / Number(value[1])
      : Number(value[0])
    : Number(value)
  return Number.isFinite(number) && number > 0
    ? Number(number.toPrecision(6))
    : undefined
}

/** Such as `Sony DSC-RX100M7` from `SONY` and `DSC-RX100M7`. */
export function cameraName(
  make: string | undefined,
  model: string | undefined,
) {
  // "NIKON CORPORATION" and "OLYMPUS IMAGING CORP."
  const brand = make?.split(/[\s,]/)[0]
  if (!brand || !model) {
    return model ?? make
  }
  const pretty = /^[A-Z]{4,}$/.test(brand)
    ? brand.charAt(0) + brand.slice(1).toLowerCase()
    : brand
  return model.toLowerCase().startsWith(brand.toLowerCase())
    ? pretty + model.slice(brand.length)
    : `${pretty} ${model}`
}

/** Turn an EXIF date such as `2024:07:01 12:30:00` into an ISO one in UTC. */
export function parseExifDate(text: string | undefined) {
  const match = text?.match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/)
  if (!match) {
    return undefined
  }
  const [, year, month, day, time] = match
  return pragueToUtc(`${year}-${month}-${day}T${time}`)
}

function validLocation(gps: GpsTags | undefined) {
  if (!Number.isFinite(gps?.Latitude) || !Number.isFinite(gps?.Longitude)) {
    return undefined
  }
  return {
    lat: gps?.Latitude,
    lon: gps?.Longitude,
    alt: Number.isFinite(gps?.Altitude) ? gps?.Altitude : undefined,
  }
}
