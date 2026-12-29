/** Words in lower case, without diacritics and punctuation. */
export function searchWords(text: string) {
  return (
    text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

/** Text for `LIKE '% word%'`: a space before every word finds their starts. */
export function searchableText(parts: (string | null | undefined)[]) {
  return parts
    .flatMap((part) => searchWords(part ?? ""))
    .map((word) => ` ${word}`)
    .join("")
}
