import type { PhotoExif } from "~~/shared/types/media"
import type { DatePrecision } from "~~/shared/types/metadata"
import { TIME_ZONE } from "~~/shared/utils/pragueTime"

const HOME_COUNTRY = "Česko"

/** Such as `14. 2. 2012 15:32`, `asi únor 2012` or `asi 2012`. */
export function formatPhotoDate(date: string, precision: DatePrecision) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("cs", { timeZone: TIME_ZONE, ...options }).format(
      new Date(date),
    )
  switch (precision) {
    case "year":
      return `asi ${format({ year: "numeric" })}`
    case "month":
      return `asi ${format({ month: "long", year: "numeric" })}`
    default: {
      const day = format({ day: "numeric", month: "numeric", year: "numeric" })
      const time = format({ hour: "numeric", minute: "2-digit" })
      return `${day} ${time}`
    }
  }
}

/** The place, with the country only when it's abroad. */
export function formatPlace(place: { name: string; country: string | null }) {
  return place.country && place.country !== HOME_COUNTRY
    ? `${place.name}, ${place.country}`
    : place.name
}

export function formatLocation({ lat, lon }: { lat: number; lon: number }) {
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`
}

/** Such as `Sony DSC-RX100M7, 19 mm, f/4, 1/125 s, ISO 100`. */
export function formatCamera(exif: PhotoExif) {
  const focalLength = exif.focalLength ?? exif.focalLength35
  return [
    exif.camera,
    focalLength && `${round(focalLength)} mm`,
    exif.aperture && `f/${round(exif.aperture)}`,
    exif.exposureTime && formatExposure(exif.exposureTime),
    exif.iso && `ISO ${exif.iso}`,
  ]
    .filter(Boolean)
    .join(", ")
}

function formatExposure(seconds: number) {
  // Some phones write one millionth when they don't know it
  if (seconds < 1 / 100_000) {
    return undefined
  }
  return seconds < 0.3
    ? `1/${Math.round(1 / seconds)} s`
    : `${round(seconds)} s`
}

function round(value: number) {
  return Math.round(value * 10) / 10
}

/** Such as `1 fotka`, `3 fotky` or `12 fotek`. */
export function formatPhotoCount(count: number) {
  switch (new Intl.PluralRules("cs").select(count)) {
    case "one":
      return `${count} fotka`
    case "few":
      return `${count} fotky`
    default:
      return `${count} fotek`
  }
}
