import { afterEach, describe, expect, it, vi } from "vitest"
import {
  AlbumSearchParamsSchema,
  AlbumUpdateSchema,
} from "~~/shared/types/albums"

const album = {
  id: "album-1",
  title: "Letní tábor",
  month: "7",
  year: "2020",
  categoryId: "category-1",
  projectId: "project-1",
}

describe("AlbumSearchParamsSchema", () => {
  afterEach(() => vi.useRealTimers())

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

  it("accepts the new year after the server started in the old one", () => {
    const nextYear = new Date().getFullYear() + 1
    const next = { ...album, year: nextYear }
    expect(AlbumSearchParamsSchema.safeParse(next).success).toBe(false)

    vi.useFakeTimers({ now: new Date(nextYear, 0, 1, 12) })
    expect(AlbumSearchParamsSchema.safeParse(next).success).toBe(true)
  })
})

describe("AlbumUpdateSchema", () => {
  it("keeps only the values it gets", () => {
    expect(AlbumUpdateSchema.parse({ title: "Výlet" })).toEqual({
      title: "Výlet",
    })
    expect(AlbumUpdateSchema.parse({ categoryId: null })).toEqual({
      categoryId: null,
    })
  })

  it("never changes the ID or the project", () => {
    expect(AlbumUpdateSchema.parse({ id: "a", projectId: "p" })).toEqual({})
  })

  it.each([
    ["a short title", { title: "Le" }],
    ["an empty month", { month: null }],
    ["an unknown sort order", { sortOrder: "size" }],
  ])("rejects %s", (_name, change) => {
    expect(AlbumUpdateSchema.safeParse(change).success).toBe(false)
  })
})
