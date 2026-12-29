import { describe, expect, it } from "vitest"
import { matchMetadata, type AlbumPhoto } from "~~/server/utils/metadataMatch"
import {
  importDateToUtc,
  MetadataImportSchema,
  type PhotoMetadata,
} from "~~/shared/types/metadata"
import { pragueYear } from "~~/shared/utils/pragueTime"

const hash = (letter: string) => letter.repeat(64)

function photo(
  id: string,
  originalName: string,
  contentHash: string | null = null,
): AlbumPhoto {
  return { id, originalName, contentHash }
}

function match(photos: AlbumPhoto[], entries: PhotoMetadata[]) {
  const { matches, unmatched, conflicts } = matchMetadata(photos, entries)
  return {
    matches: matches.map(({ entry, photoIds, by }) => [
      entries.indexOf(entry),
      by,
      photoIds,
    ]),
    unmatched: unmatched.map((entry) => entries.indexOf(entry)),
    conflicts: conflicts.map((entry) => entries.indexOf(entry)),
  }
}

describe("matchMetadata", () => {
  it("prefers the content and falls back to the name", () => {
    const photos = [
      photo("1", "a.jpg", hash("a")),
      photo("2", "b.jpg", hash("b")),
      photo("3", "c.jpg"),
    ]
    const entries = [
      { sha256: hash("a"), fileName: "b.jpg" },
      { sha256: hash("f"), fileName: "b.jpg" },
      { fileName: "c.jpg" },
      { fileName: "C.jpg" },
      { sha256: hash("e") },
    ]
    expect(match(photos, entries)).toEqual({
      matches: [
        [0, "content", ["1"]],
        [1, "name", ["2"]],
        [2, "name", ["3"]],
      ],
      unmatched: [3, 4],
      conflicts: [],
    })
  })

  it("gives the metadata to both copies of a file", () => {
    const photos = [
      photo("1", "a.jpg", hash("a")),
      photo("2", "copy.jpg", hash("a")),
    ]
    expect(match(photos, [{ sha256: hash("a") }]).matches).toEqual([
      [0, "content", ["1", "2"]],
    ])
  })

  it("never guesses between photos of the same name", () => {
    const photos = [photo("1", "a.jpg"), photo("2", "a.jpg")]
    expect(match(photos, [{ fileName: "a.jpg" }])).toMatchObject({
      matches: [],
      unmatched: [0],
    })
  })

  it("looks for names only among photos not matched by content", () => {
    const photos = [photo("1", "a.jpg", hash("a")), photo("2", "a.jpg")]
    const entries = [{ fileName: "a.jpg" }, { sha256: hash("a") }]
    expect(match(photos, entries).matches).toEqual([
      [0, "name", ["2"]],
      [1, "content", ["1"]],
    ])
  })

  it("uses no entry of a conflict", () => {
    const photos = [
      photo("1", "a.jpg", hash("a")),
      photo("2", "b.jpg"),
      photo("3", "c.jpg"),
    ]
    const entries = [
      { sha256: hash("a") },
      { sha256: hash("a"), description: "Other" },
      { fileName: "b.jpg" },
      { fileName: "b.jpg" },
      { fileName: "c.jpg" },
    ]
    expect(match(photos, entries)).toEqual({
      matches: [[4, "name", ["3"]]],
      unmatched: [],
      conflicts: [0, 1, 2, 3],
    })
  })

  it("ignores photos whose file wasn't read yet", () => {
    expect(match([photo("1", "a.jpg")], [{ sha256: hash("a") }])).toMatchObject(
      { matches: [], unmatched: [0] },
    )
  })
})

const isValid = (entry: object) =>
  MetadataImportSchema.safeParse({ photos: [entry] }).success

describe("import format", () => {
  it("accepts an entry with everything", () => {
    expect(
      isValid({
        sha256: hash("0"),
        fileName: "a.jpg",
        description: "Text",
        people: ["Anna"],
        place: { name: "Town", region: "Region", country: "Country" },
        tags: ["hill"],
        date: "2012-07-01T12:00:00",
        datePrecision: "year",
      }),
    ).toBe(true)
  })

  it.each([
    ["no photo", { description: "Text" }],
    ["an unknown key", { fileName: "a.jpg", desription: "Text" }],
    ["an unknown key of a place", { fileName: "a", place: { nme: "Town" } }],
    ["an upper case hash", { sha256: hash("A") }],
    ["a precision without a date", { fileName: "a", datePrecision: "year" }],
    ["an impossible date", { fileName: "a", date: "2012-02-30T12:00:00" }],
    ["a date without a time", { fileName: "a", date: "2012-02-20" }],
    ["a long description", { fileName: "a", description: "x".repeat(1001) }],
    ["too many people", { fileName: "a", people: Array(51).fill("Anna") }],
  ])("refuses %s", (_, entry) => {
    expect(isValid(entry)).toBe(false)
  })

  it.each([
    ["2012-07-01T12:00:00", "2012-07-01T10:00:00.000Z"],
    ["2012-01-01T00:30:00", "2011-12-31T23:30:00.000Z"],
    ["2012-07-01T12:00:00+09:00", "2012-07-01T03:00:00.000Z"],
    ["2012-07-01T12:00:00Z", "2012-07-01T12:00:00.000Z"],
  ])("reads the date %s", (date, expected) => {
    expect(importDateToUtc(date)).toBe(expected)
  })

  it("knows the year in Prague", () => {
    expect(pragueYear("2011-12-31T23:30:00.000Z")).toBe(2012)
    expect(pragueYear("2011-12-31T22:30:00.000Z")).toBe(2011)
  })

  it("knows no year of a placeholder date", () => {
    expect(pragueYear("0001-01-01T00:00:00.000Z")).toBeUndefined()
    expect(pragueYear("0000-12-31T23:02:16.000Z")).toBeUndefined()
  })
})
