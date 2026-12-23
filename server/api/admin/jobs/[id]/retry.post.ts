import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { requireAlbumMember } from "~~/server/utils/projectAccess"
import { startTranscoding } from "~~/server/utils/video-jobs"

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)

  const id = getRouterParam(event, "id")
  if (!id) {
    throw createError({ status: 400, message: "Job ID required" })
  }

  const job = await db
    .select({ albumId: schema.media.albumId })
    .from(schema.job)
    .innerJoin(schema.media, eq(schema.job.mediaId, schema.media.id))
    .where(eq(schema.job.id, id))
    .get()
  if (!job) {
    throw createError({ status: 404, message: "Job not found" })
  }
  await requireAlbumMember(event, job.albumId)

  // Reset job to pending with cleared attempts
  const [updated] = await db
    .update(schema.job)
    .set({
      status: "pending",
      attempts: 0,
      error: null,
      startedAt: null,
      completedAt: null,
    })
    .where(eq(schema.job.id, id))
    .returning()

  if (!updated) {
    throw createError({ status: 404, message: "Job not found" })
  }

  // Trigger processing
  startTranscoding()

  return updated
})
