import { describe, expect, it } from "vitest"
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime"
import type { VueWrapper } from "@vue/test-utils"
import PhotoInfo from "~/components/lightbox/PhotoInfo.vue"

const empty = {
  kind: "image",
  fileName: "a.jpg",
  dateTaken: null,
  datePrecision: "exact",
  description: null,
  place: null,
  people: [],
  location: null,
  exif: {},
  album: { title: "Výlet", slug: "vylet" },
}

const photos = {
  full: {
    ...empty,
    dateTaken: "2012-02-14T14:32:00.000Z",
    description: "Ben a Cyril na kopci.",
    place: { name: "Graz", region: null, country: "Rakousko" },
    people: [
      { name: "Ben", slug: "ben" },
      { name: "Cyril", slug: "cyril" },
    ],
    location: { lat: 47.123456, lon: 15.4 },
    exif: { camera: "Sony", iso: 100 },
  },
  partial: {
    ...empty,
    dateTaken: "2012-07-01T10:00:00.000Z",
    datePrecision: "year",
  },
  none: empty,
}

for (const [slug, photo] of Object.entries(photos)) {
  registerEndpoint(`/api/media/by-slug/${slug}`, () => ({ ...photo, slug }))
}

async function mountPanel(slug: string, showAlbum = false) {
  const props = { slug, showAlbum }
  const panel = await mountSuspended(PhotoInfo, { props })
  await expect.poll(() => panel.find("dl").exists()).toBe(true)
  return panel
}

const rowsOf = (panel: VueWrapper) => {
  const values = panel.findAll("dd")
  return panel
    .findAll("dt")
    .map((label, index) => [
      label.text(),
      values[index]?.text().replaceAll("\u00A0", " "),
    ])
}

describe("PhotoInfo", () => {
  it("shows everything known about a photo", async () => {
    const panel = await mountPanel("full", true)
    expect(panel.text()).toContain("Ben a Cyril na kopci.")
    expect(rowsOf(panel)).toEqual([
      ["Lidé", "Ben, Cyril"],
      ["Datum", "14. 2. 2012 15:32"],
      ["Místo", "Graz, Rakousko"],
      ["GPS", "47.12346, 15.40000"],
      ["Soubor", "a.jpg"],
      ["Fotoaparát", "Sony, ISO 100"],
      ["Album", "Výlet"],
    ])
    expect(panel.findAll("a").map((a) => a.attributes("href"))).toEqual([
      "/o/ben",
      "/o/cyril",
      "/a/vylet",
    ])
  })

  it("shows only the year when no more is known", async () => {
    expect(rowsOf(await mountPanel("partial"))).toEqual([
      ["Datum", "asi 2012"],
      ["Soubor", "a.jpg"],
    ])
  })

  it("shows the file name of a photo without metadata", async () => {
    expect(rowsOf(await mountPanel("none"))).toEqual([["Soubor", "a.jpg"]])
  })

  it("hides the data of the previous photo while the next ones load", async () => {
    const slug = ref("full")
    const panel = await mountSuspended({
      render: () => h(PhotoInfo, { slug: slug.value }),
    })
    await expect.poll(() => panel.text()).toContain("Ben")
    slug.value = "none"
    await nextTick()
    expect(panel.text()).not.toContain("Ben")
    await expect.poll(() => rowsOf(panel)).toEqual([["Soubor", "a.jpg"]])
  })
})
