import { describe, expect, it } from "vitest"
import { isHeic, withHeicType } from "~~/app/components/media-upload/heic"
import { ImageSchema } from "~~/shared/types/media"

function file(name: string, type = "") {
  return new File(["x"], name, { type, lastModified: 1000 })
}

describe("HEIC files", () => {
  it.each([
    ["IMG_1.HEIC", ""],
    ["IMG_1.heic", ""],
    ["IMG_1.HEIF", ""],
    ["IMG_1", "image/heic"],
    ["IMG_1", "image/heif"],
  ])("knows %s with type '%s'", (name, type) => {
    expect(isHeic(file(name, type))).toBe(true)
  })

  it("doesn't take other files for HEIC", () => {
    expect(isHeic(file("heic.jpg", "image/jpeg"))).toBe(false)
    expect(isHeic(file("video.mov"))).toBe(false)
  })

  it("adds the missing type, so the file is accepted as an image", () => {
    const typed = withHeicType(file("IMG_1.HEIC"))
    expect(typed).toMatchObject({
      name: "IMG_1.HEIC",
      type: "image/heic",
      lastModified: 1000,
    })
    expect(ImageSchema.safeParse(typed).success).toBe(true)
  })

  it("leaves other files alone", () => {
    const video = file("video.mov")
    expect(withHeicType(video)).toBe(video)
  })
})
