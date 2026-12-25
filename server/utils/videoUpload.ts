import { createWriteStream } from "node:fs"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { pipeline } from "node:stream/promises"
import { createError } from "nuxt/server"
import { blob } from "hub:blob"
import { probe } from "~~/server/utils/ffmpeg"
import {
  createMedia,
  describeMedia,
  findMedia,
  photoError,
  type StoredMedia,
} from "~~/server/utils/media"
import { idFromHash, mediaHash } from "~~/server/utils/photoFile"
import { enqueueTranscode } from "~~/server/utils/video-jobs"
import {
  cleanupTempFile,
  ensureTempDir,
  extractVideoPoster,
} from "~~/server/utils/video-variants"

interface VideoUpload {
  albumId: string
  fileName: string
  mimeType: "video/mp4" | "video/quicktime"
  content: AsyncIterable<Uint8Array>
}

/**
 * Add a video to an album and queue its transcoding. The same file sent again
 * changes nothing. Doesn't check access, see `checkAlbumMember`.
 */
export async function ingestVideo(upload: VideoUpload) {
  const { albumId, fileName, mimeType, content } = upload
  const tempPath = join(
    await ensureTempDir(),
    `${crypto.randomUUID()}-upload.tmp`,
  )
  try {
    const hash = mediaHash(albumId)
    let fileSize = 0
    await pipeline(
      content,
      async function* (chunks: AsyncIterable<Uint8Array>) {
        for await (const chunk of chunks) {
          hash.update(chunk)
          fileSize += chunk.length
          yield chunk
        }
      },
      createWriteStream(tempPath),
    )

    const id = idFromHash(hash)
    const existing = await findMedia(id)
    if (existing) {
      return describeVideo(existing, "already-exists", albumId)
    }

    const damaged = (error: unknown) => {
      console.error(`Failed to read video ${fileName}:`, error)
      return photoError(
        415,
        "The video can't be read, it is probably damaged. Export it again from the source.",
      )
    }
    const { format, streams } = await probe(tempPath).catch(
      (error: unknown) => {
        throw damaged(error)
      },
    )
    if (!streams.some((stream) => stream.codec_type === "video")) {
      throw damaged("no video stream")
    }
    const { duration, ...stored } = await storeVideo(
      id,
      tempPath,
      mimeType === "video/quicktime" ? "mov" : "mp4",
    )
    const isNew = await createMedia({
      id,
      albumId,
      kind: "video",
      mimeType,
      fileName,
      originalName: fileName,
      fileSize,
      duration,
      dateTaken: creationDate(format.tags?.creation_time),
      ...stored,
    })
    if (isNew) {
      await enqueueTranscode({
        mediaId: id,
        originalPath: stored.originalPath,
        webPath: `videos/${id}.mp4`,
      })
    }

    const video = await findMedia(id)
    if (!video) {
      throw createError({ status: 500, message: "Failed to store the video" })
    }
    return describeVideo(video, isNew ? "created" : "already-exists", albumId)
  } finally {
    await cleanupTempFile(tempPath)
  }
}

/** Store a video and its poster and return the values its record needs. */
export async function storeVideo(id: string, path: string, extension: string) {
  const { posterFull, posterThumb, posterLqip, width, height, duration } =
    await extractVideoPoster(path)
  const original = await readFile(path)

  const originalPath = `videos/${id}-original.${extension}`
  const posterPath = `videos/${id}-poster.jpg`
  const thumbnailPath = `videos/${id}-thumb.webp`

  await Promise.all([
    blob.put(originalPath, original, { addRandomSuffix: false }),
    blob.put(posterPath, posterFull, { addRandomSuffix: false }),
    blob.put(thumbnailPath, posterThumb, { addRandomSuffix: false }),
  ])

  return {
    lqip: posterLqip,
    thumbnailPath,
    posterPath,
    originalPath,
    width,
    height,
    duration,
  }
}

/** Cameras write the time in UTC, and 1904 or 1970 when they don't know it. */
export function creationDate(text: string | undefined) {
  const time = Date.parse(text ?? "")
  return time > Date.UTC(1971, 0) ? new Date(time).toISOString() : undefined
}

function describeVideo(
  video: StoredMedia,
  status: "created" | "already-exists",
  albumId: string,
) {
  const warnings = video.dateTaken
    ? []
    : ["The video has no creation date, so it can't be sorted by date."]
  return describeMedia(video, status, albumId, warnings)
}
