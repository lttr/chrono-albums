import {
  defineEventHandler,
  createError,
  getQuery,
  readMultipartFormData,
  H3Error,
} from "h3"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { blob } from "hub:blob"
import { db, schema } from "hub:db"
import { createWriteStream } from "fs"
import { readFile } from "fs/promises"
import { pipeline } from "stream/promises"
import { Readable } from "stream"
import { join } from "path"
import {
  ACCEPTED_MIME_TYPES,
  MAX_SOURCE_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
} from "~~/shared/types/media"
import type { MediaUploadData } from "../types/media"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { requireAlbumMember } from "~~/server/utils/projectAccess"
import { heicToJpeg } from "../utils/heic"
import { generateVariants } from "../utils/image-variants"
import { storeVariants } from "../utils/media"
import { isHeif } from "../utils/photoFile"
import {
  extractVideoPoster,
  ensureTempDir,
  cleanupTempFile,
} from "../utils/video-variants"

export interface UploadResponse {
  success: boolean
  id: string
  // Image variant data (only for images)
  lqip?: string
  thumbnailPath?: string
  fullPath?: string
  originalPath?: string
  fileSize?: number
  width?: number
  height?: number
  // Video-specific
  posterPath?: string
  duration?: number
  processing?: boolean
}

export default defineEventHandler(async (event): Promise<UploadResponse> => {
  // Before the body is read, so a rejected upload costs nothing
  const authEvent = { req: { headers: event.headers } }
  await requireAuthSession(authEvent)

  const { albumId } = getQuery(event)
  if (typeof albumId !== "string" || !albumId) {
    throw createError({ statusCode: 400, statusMessage: "No album id" })
  }
  await requireAlbumMember(authEvent, albumId)

  const parts = await readMultipartFormData(event)

  if (!parts || parts.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: "No files uploaded",
    })
  }

  const uploadData: Partial<MediaUploadData> = {}
  for (const part of parts) {
    switch (part.name) {
      case "file":
        uploadData.file = part.data
        uploadData.fileName = part.filename
        uploadData.fileSize = part.data.length
        uploadData.mimeType = part.type
        break
      case "id":
        uploadData.id = part.data.toString()
        break
      default:
        console.warn("Unknown part", part)
    }
  }

  // Validate file type
  if (
    !uploadData.mimeType ||
    !ACCEPTED_MIME_TYPES.includes(uploadData.mimeType)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: `File type ${
        uploadData.mimeType || "unknown"
      } not allowed. Allowed types: ${ACCEPTED_MIME_TYPES.join(", ")}`,
    })
  }

  // Validate file size
  const maxImageSize = MAX_SOURCE_IMAGE_SIZE_BYTES
  const maxVideoSize = MAX_VIDEO_SIZE_BYTES
  if (
    (uploadData.mimeType.startsWith("image") &&
      uploadData.fileSize &&
      uploadData.fileSize > maxImageSize) ||
    (uploadData.mimeType.startsWith("video") &&
      uploadData.fileSize &&
      uploadData.fileSize > maxVideoSize)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: `File ${uploadData.fileName} is too big`,
    })
  }

  if (!uploadData.file) {
    throw createError({ statusCode: 400, statusMessage: "No file data" })
  }

  if (!uploadData.id) {
    throw createError({ statusCode: 400, statusMessage: "No file id" })
  }

  // The ID becomes part of the file paths
  if (!z.uuid().safeParse(uploadData.id).success) {
    throw createError({ statusCode: 400, statusMessage: "Invalid file id" })
  }

  // Otherwise the upload would overwrite the files of existing media
  const existing = await db
    .select({ id: schema.media.id })
    .from(schema.media)
    .where(eq(schema.media.id, uploadData.id))
    .get()
  if (existing) {
    throw createError({ statusCode: 409, statusMessage: "File id is taken" })
  }

  const isImage = uploadData.mimeType.startsWith("image")

  try {
    if (isImage) {
      const { id } = uploadData
      const generated = await decodePhoto(uploadData.file)
      const stored = await storeVariants(id, generated)
      return {
        success: true,
        id,
        fileSize: generated.variants.original.length,
        ...stored,
      }
    } else {
      // Video: extract poster, store original, enqueue transcoding
      const id = uploadData.id
      const ext = getVideoExtension(uploadData.mimeType)

      // Write upload to temp file (avoids holding in memory)
      const tempDir = await ensureTempDir()
      const tempVideoPath = join(tempDir, `${id}-upload.${ext}`)

      await pipeline(
        Readable.from(uploadData.file),
        createWriteStream(tempVideoPath),
      )

      try {
        // Extract poster from temp file
        const { posterFull, posterThumb, posterLqip, width, height, duration } =
          await extractVideoPoster(tempVideoPath)

        const originalPath = `videos/${id}-original.${ext}`
        const posterPath = `videos/${id}-poster.jpg`
        const thumbnailPath = `videos/${id}-thumb.webp`

        // Upload original video and poster variants to blob
        const originalVideoBuffer = await readFile(tempVideoPath)
        await Promise.all([
          blob.put(originalPath, originalVideoBuffer, {
            addRandomSuffix: false,
          }),
          blob.put(posterPath, posterFull, { addRandomSuffix: false }),
          blob.put(thumbnailPath, posterThumb, { addRandomSuffix: false }),
        ])

        return {
          success: true,
          id,
          lqip: posterLqip,
          thumbnailPath,
          posterPath,
          originalPath,
          width,
          height,
          duration,
          processing: true,
        }
      } finally {
        // Always clean up temp file
        await cleanupTempFile(tempVideoPath)
      }
    }
  } catch (error) {
    console.error(error)
    if (error instanceof H3Error) {
      throw error
    }

    throw createError({
      statusCode: 500,
      statusMessage: "Error uploading files",
    })
  }
})

async function decodePhoto(file: Buffer) {
  try {
    return await generateVariants(isHeif(file) ? await heicToJpeg(file) : file)
  } catch (error) {
    console.error("Failed to decode a photo:", error)
    throw createError({
      statusCode: 415,
      statusMessage: "The photo can't be decoded",
      message: "Fotku se nepodařilo přečíst. Zkus ji nahrát jako JPEG.",
    })
  }
}

function getVideoExtension(mimeType: string): string {
  const map: Record<string, string> = {
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/x-msvideo": "avi",
  }
  return map[mimeType] ?? "mp4"
}
