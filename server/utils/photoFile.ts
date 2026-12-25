import { createHash, type Hash } from "node:crypto"
import * as ExifReader from "exifreader"
import type { GpsTags } from "~~/shared/types/media"

// Node finds no named exports in this CommonJS package, only the default one,
// which its types don't have
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same module
const { load } = (
  "default" in ExifReader ? ExifReader.default : ExifReader
) as typeof ExifReader

// EXIF dates have no time zone. The web uploader reads them in the browser's
// zone, which is this one for the people who use the app.
const TIME_ZONE = "Europe/Prague"
const DAY = 24 * 60 * 60 * 1000

// Swedish dates look like ISO ones
const localTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "medium",
})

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

/** Turn an EXIF date such as `2024:07:01 12:30:00` into an ISO one in UTC. */
export function parseExifDate(text: string | undefined) {
  // Year 1 is a common placeholder for no date, and zoneOffset needs four digits
  const match = text?.match(
    /^((?:1[89]|2\d)\d\d):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/,
  )
  if (!match) {
    return undefined
  }
  const [, year, month, day, time] = match
  const iso = `${year}-${month}-${day}T${time}.000Z`
  const local = Date.parse(iso)
  // Cameras without a set clock write zeros, and February 31 would roll over
  if (Number.isNaN(local) || new Date(local).toISOString() !== iso) {
    return undefined
  }

  // The day before decides the hour that repeats in autumn, as browsers do
  const offsetBefore = zoneOffset(local - DAY)
  const guess = local - offsetBefore
  const offset = zoneOffset(guess)
  return new Date(
    offset === offsetBefore ? guess : local - offset,
  ).toISOString()
}

function zoneOffset(time: number) {
  return Date.parse(`${localTime.format(time).replace(" ", "T")}Z`) - time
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
