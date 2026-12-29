// Photos rarely say their time zone. The web uploader reads their dates in the
// browser's zone, which is this one for the people who use the app.
export const TIME_ZONE = "Europe/Prague"
// Dates outside are placeholders or mistakes
export const MIN_YEAR = 1800
export const MAX_YEAR = 2998
const DAY = 24 * 60 * 60 * 1000

// Swedish dates look like ISO ones
const localTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "medium",
})

/** Turn a Prague time such as `2024-07-01T12:30:00` into an ISO one in UTC. */
export function pragueToUtc(text: string) {
  // Year 1 is a common placeholder for no date, and zoneOffset needs four digits
  if (!/^(?:1[89]|2\d)\d\d-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(text)) {
    return undefined
  }
  const iso = `${text}.000Z`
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

/** Year of a UTC time in Prague, undefined for a placeholder date. */
export function pragueYear(utc: string) {
  // Years before 1000 have fewer digits
  const year = Number(localTime.format(new Date(utc)).split("-")[0])
  return year >= MIN_YEAR && year <= MAX_YEAR ? year : undefined
}

function zoneOffset(time: number) {
  return Date.parse(`${localTime.format(time).replace(" ", "T")}Z`) - time
}
