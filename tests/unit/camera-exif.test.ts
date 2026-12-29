import sharp from "sharp"
import { describe, expect, it } from "vitest"
import {
  cameraName,
  describeOriginal,
  readCameraExif,
} from "~~/server/utils/photoFile"

const plain = sharp({
  create: { width: 8, height: 8, channels: 3, background: "red" },
}).jpeg()

describe("camera EXIF", () => {
  it("reads the camera and its settings", async () => {
    const file = await plain
      .clone()
      .withExif({
        IFD0: { Make: "SONY", Model: "DSC-RX100M7" },
        IFD2: {
          LensModel: "24-200mm F2.8-4.5",
          FocalLength: "19/1",
          FocalLengthIn35mmFilm: "52",
          FNumber: "4/1",
          ExposureTime: "1/125",
          ISOSpeedRatings: "100",
        },
      })
      .toBuffer()
    expect(readCameraExif(file)).toEqual({
      camera: "Sony DSC-RX100M7",
      lens: "24-200mm F2.8-4.5",
      focalLength: 19,
      focalLength35: 52,
      aperture: 4,
      exposureTime: 0.008,
      iso: 100,
    })
  })

  it("leaves out what the file doesn't have", async () => {
    const file = await plain
      .clone()
      .withExif({ IFD2: { FNumber: "0/1", ExposureTime: "0/0" } })
      .toBuffer()
    expect(readCameraExif(file)).toEqual({})
    expect(readCameraExif(await plain.clone().toBuffer())).toEqual({})
    expect(readCameraExif(Buffer.from("no photo"))).toEqual({})
  })

  it("hashes the bytes", () => {
    expect(describeOriginal(Buffer.from("abc")).contentHash).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    )
  })

  it.each([
    ["NIKON CORPORATION", "NIKON D90", "Nikon D90"],
    ["Canon", "Canon EOS 5D", "Canon EOS 5D"],
    ["OLYMPUS IMAGING CORP.", "E-M10", "Olympus E-M10"],
    ["HTC", "Desire", "HTC Desire"],
    [undefined, "Phone", "Phone"],
    ["Maker", undefined, "Maker"],
    [undefined, undefined, undefined],
  ])("names %s %s", (make, model, expected) => {
    expect(cameraName(make, model)).toBe(expected)
  })
})
