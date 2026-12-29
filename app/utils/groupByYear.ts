import { pragueYear } from "~~/shared/utils/pragueTime"

/** Sections of media sorted by date, with the index where each one starts. */
export function groupByYear<T extends { dateTaken: string | null }>(
  media: T[],
) {
  const groups: { label: string; start: number; media: T[] }[] = []
  for (const [index, item] of media.entries()) {
    const year = item.dateTaken ? pragueYear(item.dateTaken) : undefined
    const label = year ? String(year) : "Bez data"
    const last = groups.at(-1)
    if (last?.label === label) {
      last.media.push(item)
    } else {
      groups.push({ label, start: index, media: [item] })
    }
  }
  return groups
}
