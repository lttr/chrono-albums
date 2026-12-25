import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import ffmpegPath from "ffmpeg-static"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { probe, transcodeToWeb } from "~~/server/utils/ffmpeg"
import {
  extractVideoPoster,
  getVideoMetadata,
} from "~~/server/utils/video-variants"

const dir = await mkdtemp(join(tmpdir(), "chrono-albums-ffmpeg-"))
const video = join(dir, "source.mov")

describe("video processing", () => {
  beforeAll(async () => {
    // Two seconds of a test picture with a tone, taller than the web limit
    await promisify(execFile)(ffmpegPath!, [
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x1200:rate=10:duration=2",
      "-f",
      "lavfi",
      "-i",
      "sine=duration=2",
      "-c:v",
      "mpeg4",
      "-c:a",
      "aac",
      video,
    ])
  })

  afterAll(() => rm(dir, { recursive: true, force: true }))

  it("reads the size and the duration", async () => {
    const metadata = await getVideoMetadata(video)
    expect(metadata).toMatchObject({ width: 640, height: 1200 })
    expect(metadata.duration).toBeCloseTo(2, 0)
  })

  it("makes a poster from the first frame", async () => {
    const poster = await extractVideoPoster(video)
    expect(await sharp(poster.posterFull).metadata()).toMatchObject({
      format: "jpeg",
      width: 640,
      height: 1200,
    })
    expect(await sharp(poster.posterThumb).metadata()).toMatchObject({
      format: "webp",
      width: 320,
      height: 600,
    })
    expect(poster.posterLqip).toMatch(/^data:image\/jpeg;base64,/)
  })

  it("transcodes to an MP4 of at most 1080 px", async () => {
    const output = join(dir, "web.mp4")
    await transcodeToWeb(video, output)
    const { streams, format } = await probe(output)
    expect(streams).toMatchObject([
      { codec_type: "video", codec_name: "h264", width: 576, height: 1080 },
      { codec_type: "audio", codec_name: "aac" },
    ])
    expect(format.duration).toBeCloseTo(2, 0)
  })

  it("fails for a file that is no video", async () => {
    await expect(getVideoMetadata(import.meta.filename)).rejects.toThrow()
    await expect(
      transcodeToWeb(import.meta.filename, join(dir, "none.mp4")),
    ).rejects.toThrow()
  })
})
