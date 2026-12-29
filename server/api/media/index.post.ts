import { defineEventHandler, createError, readValidatedBody } from "nuxt/server"
import { z } from "zod"
import { mediaInsertSchema } from "~~/server/db/schema"
import { createMedia, readOriginal } from "~~/server/utils/media"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { requireAlbumMember } from "~~/server/utils/projectAccess"
import { enqueueTranscode } from "~~/server/utils/video-jobs"

// Paths must be the ones /api/upload made for this ID. Any other path could
// point to a file of another project.
const MediaCreateSchema = mediaInsertSchema
  .extend({ id: z.uuid() })
  .refine(
    (media) =>
      [
        media.thumbnailPath,
        media.fullPath,
        media.originalPath,
        media.posterPath,
        media.webPath,
      ].every((path) => !path || isUploadPath(path, media.id)),
    "Media paths don't belong to this ID",
  )

function isUploadPath(path: string, id: string) {
  const [folder, file, ...rest] = path.split("/")
  return (
    (folder === "photos" || folder === "videos") &&
    file?.startsWith(`${id}-`) === true &&
    rest.length === 0
  )
}

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)
  const body = await readValidatedBody(event, MediaCreateSchema)
  await requireAlbumMember(event, body.albumId)

  try {
    const original =
      body.kind === "image" && body.originalPath
        ? await readOriginal(body.originalPath)
        : undefined
    if (!(await createMedia({ ...body, ...original }))) {
      throw new Error("Media ID is taken")
    }

    // Enqueue video transcoding after media record exists
    if (body.kind === "video" && body.originalPath) {
      await enqueueTranscode({
        mediaId: body.id,
        originalPath: body.originalPath,
        webPath: `videos/${body.id}.mp4`,
      })
    }

    return {
      id: body.id,
      success: true,
    }
  } catch (error) {
    console.error("Failed to create media:", error)
    throw createError({
      status: 500,
      statusText: "Failed to create media",
      data: error instanceof Error ? { message: error.message } : undefined,
    })
  }
})
