import { expect, it } from "vitest"
import { searchableText, searchWords } from "~~/shared/utils/searchText"

it("puts a space before every word, without diacritics and punctuation", () => {
  expect(
    searchableText(["Žaneta s batohem.", null, undefined, "Česko–Rakousko"]),
  ).toBe(" zaneta s batohem cesko rakousko")
  expect(searchableText([])).toBe("")
})

it("prepares a query the same way", () => {
  expect(searchWords("  ŽANETA, batoh ")).toEqual(["zaneta", "batoh"])
})

it("leaves no wildcard in a query", () => {
  expect(searchWords("100% a_b")).toEqual(["100", "a", "b"])
  expect(searchWords("%_")).toEqual([])
})
