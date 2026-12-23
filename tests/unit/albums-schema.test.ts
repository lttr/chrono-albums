import { describe, expect, it } from "vitest"
import { AlbumSearchParamsSchema } from "~~/shared/types/albums"

const album = {
  id: "album-1",
  title: "Letní tábor",
  month: "7",
  year: "2020",
  categoryId: "category-1",
  projectId: "project-1",
}

describe("AlbumSearchParamsSchema", () => {
  it("turns month and year from the form into numbers", () => {
    expect(AlbumSearchParamsSchema.parse(album)).toMatchObject({
      month: 7,
      year: 2020,
    })
  })

  it.each([
    ["a short title", { title: "Le" }],
    ["a month out of range", { month: "13" }],
    ["a year before the first one", { year: "1967" }],
  ])("rejects %s", (_name, change) => {
    const result = AlbumSearchParamsSchema.safeParse({ ...album, ...change })
    expect(result.success).toBe(false)
  })
})
