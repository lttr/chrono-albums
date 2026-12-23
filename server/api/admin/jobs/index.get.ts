import { createError, defineEventHandler, getQuery } from "nuxt/server"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"

export default defineEventHandler(async (event) => {
  const session = await requireAuthSession(event)

  const query = getQuery(event)
  const status = schema.job.status.enumValues.find((s) => s === query.status)

  if (query.status && !status) {
    throw createError({ status: 400, message: "Unknown job status" })
  }

  const ownJobs = inArray(
    schema.job.mediaId,
    db
      .select({ id: schema.media.id })
      .from(schema.media)
      .innerJoin(schema.album, eq(schema.media.albumId, schema.album.id))
      .where(
        inArray(schema.album.projectId, projectIdsOfUser(session.user.id)),
      ),
  )

  const jobs = await db
    .select()
    .from(schema.job)
    .where(and(ownJobs, status && eq(schema.job.status, status)))
    .orderBy(desc(schema.job.createdAt))
    .limit(100)

  const [stats] = await db
    .select({
      pending: sql<number>`sum(case when status = 'pending' then 1 else 0 end)`,
      processing: sql<number>`sum(case when status = 'processing' then 1 else 0 end)`,
      completed: sql<number>`sum(case when status = 'completed' then 1 else 0 end)`,
      failed: sql<number>`sum(case when status = 'failed' then 1 else 0 end)`,
    })
    .from(schema.job)
    .where(ownJobs)

  return {
    jobs,
    stats,
  }
})
