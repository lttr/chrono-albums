import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { startTranscoding } from "~~/server/utils/video-jobs"

export default defineEventHandler(async (event) => {
  // TODO: Add auth check for admin role
  const id = getRouterParam(event, "id")
  if (!id) {
    throw createError({ status: 400, message: "Job ID required" })
  }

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
