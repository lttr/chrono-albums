import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { init as initDecoder } from "@jsquash/jpeg/decode"
import { init as initEncoder } from "@jsquash/jpeg/encode"
import { initResize } from "@jsquash/resize"
import sharp from "sharp"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { convertPhoto } from "~/components/media-upload/convertPhoto"

const require = createRequire(import.meta.url)

async function wasm(path: string) {
  return WebAssembly.compile(await readFile(require.resolve(path)))
}

// What the browser has and Node doesn't
class ImageDataStub {
  constructor(
    public data: Uint8ClampedArray,
    public width: number,
    public height: number,
  ) {}
}

beforeAll(async () => {
  vi.stubGlobal("ImageData", ImageDataStub)
  await initDecoder(await wasm("@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm"))
  await initEncoder(await wasm("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm"))
  await initResize(
    await wasm("@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm"),
  )
})

function photo(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: "red" },
  }).withMetadata({ orientation: 6, icc: "p3" })
}

async function convert(file: Buffer, isHeic = false) {
  const jpeg = await convertPhoto(new Uint8Array(file), isHeic)
  return jpeg && Buffer.from(jpeg)
}

/** The numbers of one pixel, without a color conversion. */
function pixel(file: Buffer | undefined) {
  return sharp(file)
    .keepIccProfile()
    .extract({ left: 9, top: 9, width: 1, height: 1 })
    .raw()
    .toBuffer()
}

describe("convertPhoto", () => {
  it("shrinks a big JPEG and keeps its colors and EXIF", async () => {
    const file = await photo(5000, 500).jpeg({ quality: 100 }).toBuffer()
    const source = await sharp(file).metadata()
    const jpeg = await convert(file)
    const result = await sharp(jpeg).metadata()
    expect(result).toMatchObject({ format: "jpeg", width: 4032, height: 403 })
    expect(result.icc).toEqual(source.icc)
    expect(result.exif).toEqual(source.exif)
    // The numbers stay, whatever the color profile
    const [before, after] = await Promise.all(
      [file, jpeg].map((data) => pixel(data)),
    )
    for (const [i, value] of before!.entries()) {
      expect(Math.abs(value - after![i]!)).toBeLessThanOrEqual(2)
    }
  })

  it("leaves a JPEG that fits, and a grayscale one, as it is", async () => {
    expect(await convert(await photo(400, 300).jpeg().toBuffer())).toBe(
      undefined,
    )
    const gray = sharp({
      create: { width: 5000, height: 50, channels: 3, background: "gray" },
    }).toColourspace("b-w")
    expect(await convert(await gray.jpeg().toBuffer())).toBe(undefined)
  })

  it("converts a HEIC", async () => {
    const jpeg = await convert(
      await readFile("fixtures/images/test.heic"),
      true,
    )
    expect(await sharp(jpeg).metadata()).toMatchObject({
      format: "jpeg",
      width: 320,
      height: 240,
    })
  })

  it("fails on a damaged HEIC", async () => {
    await expect(
      convert(Buffer.from("\0\0\0\x18ftypheic"), true),
    ).rejects.toThrow()
  })
})
