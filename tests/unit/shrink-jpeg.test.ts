import { describe, expect, it } from "vitest"
import { shrinkJpeg } from "~~/app/components/media-upload/compress"

describe("shrinkJpeg", () => {
  it.each([
    [4032, 3024],
    [3024, 4032],
    [800, 600],
  ])("returns a %d × %d photo unchanged", async (width, height) => {
    const photo = new Blob(["x"], { type: "image/jpeg" })
    expect(await shrinkJpeg(photo, { width, height })).toBe(photo)
  })
})
