import { describe, expect, it } from "vitest"
import { groupByYear } from "~/utils/groupByYear"
import {
  formatCamera,
  formatPhotoCount,
  formatPhotoDate,
  formatPlace,
} from "~/utils/photoInfo"

const plain = (text: string) => text.replaceAll("\u00A0", " ")

describe("formatPhotoDate", () => {
  it.each([
    ["exact", "2012-02-14T14:32:00.000Z", "14. 2. 2012 15:32"],
    ["month", "2012-02-15T11:00:00.000Z", "asi únor 2012"],
    ["year", "2012-07-01T10:00:00.000Z", "asi 2012"],
    // Already the next year in Prague
    ["year", "2011-12-31T23:30:00.000Z", "asi 2012"],
  ] as const)("shows a date with the precision %s", (precision, date, text) => {
    expect(plain(formatPhotoDate(date, precision))).toBe(text)
  })
})

describe("formatCamera", () => {
  it.each([
    [
      {
        camera: "Sony DSC-RX100M7",
        focalLength: 19.04,
        aperture: 4,
        exposureTime: 0.008,
        iso: 100,
      },
      "Sony DSC-RX100M7, 19 mm, f/4, 1/125 s, ISO 100",
    ],
    [{ camera: "Nokia", exposureTime: 0.000001 }, "Nokia"],
    [{ exposureTime: 2.5 }, "2.5 s"],
    [{}, ""],
  ])("formats %j", (exif, text) => {
    expect(formatCamera(exif)).toBe(text)
  })
})

it("names the country only abroad", () => {
  expect(formatPlace({ name: "Lhota", country: "Česko" })).toBe("Lhota")
  expect(formatPlace({ name: "Lhota", country: null })).toBe("Lhota")
  expect(formatPlace({ name: "Graz", country: "Rakousko" })).toBe(
    "Graz, Rakousko",
  )
})

it("counts photos in Czech", () => {
  expect([1, 3, 5, 22].map(formatPhotoCount)).toEqual([
    "1 fotka",
    "3 fotky",
    "5 fotek",
    "22 fotek",
  ])
})

it("groups sorted media by the year in Prague", () => {
  const media = [
    { dateTaken: "2011-05-01T10:00:00.000Z" },
    { dateTaken: "2011-12-31T23:30:00.000Z" },
    { dateTaken: "2012-05-01T10:00:00.000Z" },
    { dateTaken: "0001-01-01T00:00:00.000Z" },
    { dateTaken: null },
  ]
  expect(groupByYear(media)).toEqual([
    { label: "2011", start: 0, media: [media[0]] },
    { label: "2012", start: 1, media: [media[1], media[2]] },
    { label: "Bez data", start: 3, media: [media[3], media[4]] },
  ])
})
