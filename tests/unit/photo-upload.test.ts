import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { readFile } from "node:fs/promises"
import { heicToJpeg } from "~~/server/utils/heic"
import { MAX_IMAGE_SIZE_BYTES } from "~~/shared/types/media"
import { embedMetadata, readJpegInfo, uprightExif } from "~~/shared/utils/jpeg"
import { generateVariants } from "~~/server/utils/image-variants"
import {
  isHeif,
  isJpeg,
  parseExifDate,
  photoId,
  readPhotoExif,
} from "~~/server/utils/photoFile"
import { createUploadToken, readUploadToken } from "~~/server/utils/uploadToken"

const claims = { albumId: "album-1", userId: "user-1", expiresAt: 1000 }

function photo(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: "red" },
  }).jpeg()
}

describe("upload token", () => {
  const token = createUploadToken(claims, "secret")

  it("returns what was signed", () => {
    expect(readUploadToken(token, "secret")).toEqual(claims)
  })

  it("rejects another secret, a changed album and garbage", () => {
    const [, signature] = token.split(".")
    const other = createUploadToken({ ...claims, albumId: "album-2" }, "secret")
    const forged = `${other.split(".")[0]}.${signature}`
    expect(readUploadToken(token, "other")).toBeUndefined()
    for (const bad of [forged, `${token}x`, `${token}.x`, "", ".", "a.b"]) {
      expect(readUploadToken(bad, "secret")).toBeUndefined()
    }
  })

  it("is never signed without a secret", () => {
    expect(() => createUploadToken(claims, "")).toThrow("secret")
  })
})

describe("photoId", () => {
  const file = Buffer.from("photo")

  it("is a UUID that depends on the album and the content", () => {
    const id = photoId("album-1", file)
    expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-8[\da-f]{3}-[89ab][\da-f]{3}-/)
    expect(photoId("album-1", Buffer.from("photo"))).toBe(id)
    expect(photoId("album-2", file)).not.toBe(id)
    expect(photoId("album-1", Buffer.from("other"))).not.toBe(id)
  })
})

describe("parseExifDate", () => {
  it.each([
    ["summer", "2024:07:01 12:30:00", "2024-07-01T10:30:00.000Z"],
    ["winter", "2024:01:01 00:30:00", "2023-12-31T23:30:00.000Z"],
    ["before spring change", "2024:03:31 01:59:59", "2024-03-31T00:59:59.000Z"],
    ["after spring change", "2024:03:31 03:00:00", "2024-03-31T01:00:00.000Z"],
    ["the repeated hour", "2024:10:27 02:30:00", "2024-10-27T00:30:00.000Z"],
    ["after autumn change", "2024:10:27 03:00:00", "2024-10-27T02:00:00.000Z"],
  ])("reads Prague time in %s", (_name, text, expected) => {
    expect(parseExifDate(text)).toBe(expected)
  })

  it.each([
    undefined,
    "",
    "0000:00:00 00:00:00",
    "0001:01:01 00:00:00",
    "2024:02:31 10:00:00",
    "now",
  ])("has no date for %s", (text) => {
    expect(parseExifDate(text)).toBeUndefined()
  })
})

describe("photo file", () => {
  it("knows formats by their bytes", async () => {
    expect(isJpeg(await photo(8, 8).toBuffer())).toBe(true)
    expect(isJpeg(await photo(8, 8).png().toBuffer())).toBe(false)
    expect(isHeif(Buffer.from("\0\0\0\x18ftypheic"))).toBe(true)
  })

  it("reads the date and the position", async () => {
    const file = await photo(8, 8)
      .withExif({
        IFD2: { DateTimeOriginal: "2024:07:01 12:30:00" },
        IFD3: {
          GPSLatitudeRef: "S",
          GPSLatitude: "50/1 30/1 0/1",
          GPSLongitudeRef: "E",
          GPSLongitude: "14/1 15/1 0/1",
        },
      })
      .toBuffer()
    expect(readPhotoExif(file)).toEqual({
      dateTaken: "2024-07-01T10:30:00.000Z",
      location: { lat: -50.5, lon: 14.25, alt: undefined },
    })
  })

  it("has no date and location without EXIF", async () => {
    const none = { dateTaken: undefined, location: undefined }
    expect(readPhotoExif(await photo(8, 8).toBuffer())).toEqual(none)
  })
})

describe("generateVariants", () => {
  it("keeps a fitting JPEG byte for byte", async () => {
    const file = await photo(4032, 30)
      .withMetadata({ orientation: 6 })
      .toBuffer()
    const { variants, metadata } = await generateVariants(file)
    expect(variants.original.equals(file)).toBe(true)
    expect(metadata).toEqual({ width: 30, height: 4032 })
    expect(await sharp(variants.full).metadata()).toMatchObject({
      width: 15,
      height: 2000,
    })
  })

  it("encodes a JPEG again if it is too heavy", async () => {
    const file = Buffer.concat([
      await photo(80, 40).toBuffer(),
      Buffer.alloc(MAX_IMAGE_SIZE_BYTES),
    ])
    const { variants, metadata } = await generateVariants(file)
    expect(variants.original.length).toBeLessThan(MAX_IMAGE_SIZE_BYTES)
    expect(metadata).toEqual({ width: 80, height: 40 })
  })

  it("scales a bigger JPEG down, upright and with its colors", async () => {
    const file = await photo(5000, 50)
      .withMetadata({ orientation: 6 })
      .withIccProfile("p3")
      .toBuffer()
    const { variants, metadata } = await generateVariants(file)
    expect(metadata).toEqual({ width: 40, height: 4032 })
    const stored = await sharp(variants.original).metadata()
    expect(stored).toMatchObject(metadata)
    expect(stored.icc).toEqual((await sharp(file).metadata()).icc)
  })
})

describe("HEIC conversion", () => {
  it("makes a JPEG", async () => {
    const jpeg = await heicToJpeg(await readFile("fixtures/images/test.heic"))
    expect(await sharp(jpeg).metadata()).toMatchObject({
      format: "jpeg",
      width: 320,
      height: 240,
    })
  })

  it("refuses a damaged file", async () => {
    await expect(
      heicToJpeg(Buffer.from("\0\0\0\x18ftypheic")),
    ).rejects.toThrow()
  })

  it("embeds the EXIF, upright, and the color profile", async () => {
    const source = await photo(80, 40)
      .withExif({ IFD2: { DateTimeOriginal: "2024:07:01 12:30:00" } })
      .withIccProfile("p3")
      .withMetadata({ orientation: 6, icc: "p3" })
      .toBuffer()
    const { exif, icc } = await sharp(source).metadata()
    const plain = await photo(80, 40).toBuffer()
    const jpeg = embedMetadata(plain, { exif: uprightExif(exif!), icc })
    const result = await sharp(jpeg).metadata()
    expect(result.orientation).toBe(1)
    expect(result.icc).toEqual(icc)
    expect(readPhotoExif(Buffer.from(jpeg)).dateTaken).toBe(
      "2024-07-01T10:30:00.000Z",
    )
  })
})

describe("readJpegInfo", () => {
  it("reads the size, EXIF and color profile", async () => {
    const file = await photo(80, 40)
      .withMetadata({ orientation: 6, icc: "p3" })
      .toBuffer()
    const { exif, icc } = await sharp(file).metadata()
    const info = readJpegInfo(file)
    expect(info).toMatchObject({ width: 80, height: 40, components: 3 })
    expect(Buffer.from(info!.exif!)).toEqual(exif)
    expect(Buffer.from(info!.icc!)).toEqual(icc)
  })

  it("joins a color profile split into several segments", async () => {
    const icc = new Uint8Array(150_000).map((_, i) => i % 251)
    const file = embedMetadata(await photo(8, 8).toBuffer(), { icc })
    expect(readJpegInfo(file)?.icc).toEqual(icc)
  })

  it("has no info for another format or a cut file", async () => {
    const jpeg = await photo(8, 8).toBuffer()
    expect(readJpegInfo(await photo(8, 8).png().toBuffer())).toBeUndefined()
    expect(readJpegInfo(jpeg.subarray(0, 30))).toBeUndefined()
  })
})
