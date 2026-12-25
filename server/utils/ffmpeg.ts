import { execFile } from "node:child_process"
import { promisify } from "node:util"
import ffprobe from "@ffprobe-installer/ffprobe"
import ffmpegPath from "ffmpeg-static"
import { z } from "zod"

const run = promisify(execFile)

// Only problems on stderr, and never wait for input
const QUIET = ["-hide_banner", "-loglevel", "error", "-nostdin", "-y"]
const MAX_FRAME_BYTES = 100 * 1024 * 1024

const ProbeSchema = z.object({
  streams: z.array(
    z.object({
      codec_type: z.string().optional(),
      codec_name: z.string().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
    }),
  ),
  format: z.object({
    duration: z.coerce.number().optional(),
    tags: z.record(z.string(), z.string()).optional(),
  }),
})

/** Read the streams and the container data of a media file. */
export async function probe(path: string) {
  const { stdout } = await run(ffprobe.path, [
    "-v",
    "error",
    "-show_streams",
    "-show_format",
    "-of",
    "json",
    path,
  ])
  return ProbeSchema.parse(JSON.parse(stdout))
}

/** The first frame of a video as a JPEG. */
export async function extractFrame(videoPath: string): Promise<Buffer> {
  const { stdout } = await run(
    ffmpeg(),
    [
      ...QUIET,
      "-i",
      videoPath,
      "-frames:v",
      "1",
      "-c:v",
      "mjpeg",
      "-f",
      "image2pipe",
      "pipe:1",
    ],
    { encoding: "buffer", maxBuffer: MAX_FRAME_BYTES },
  )
  return stdout
}

/** Make an MP4 that browsers play, at most 1080 px high. */
export async function transcodeToWeb(inputPath: string, outputPath: string) {
  await run(ffmpeg(), [
    ...QUIET,
    "-i",
    inputPath,
    "-c:v",
    "libx264",
    "-crf",
    "23",
    "-preset",
    "medium",
    "-vf",
    "scale=-2:'min(1080,ih)'",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    "-f",
    "mp4",
    outputPath,
  ])
}

function ffmpeg() {
  if (!ffmpegPath) {
    throw new Error("ffmpeg-static has no binary for this platform")
  }
  return ffmpegPath
}
