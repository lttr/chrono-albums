import { createError, defineEventHandler, getQuery } from "nuxt/server"
import { sql, desc, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireAuthSession } from "~~/server/utils/mockAuth"

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)

  const query = getQuery(event)
  const status = schema.job.status.enumValues.find((s) => s === query.status)

  if (query.status && !status) {
    throw createError({ status: 400, message: "Unknown job status" })
  }

  let jobs
  if (status) {
    jobs = await db
      .select()
      .from(schema.job)
      .where(eq(schema.job.status, status))
      .orderBy(desc(schema.job.createdAt))
      .limit(100)
  } else {
    jobs = await db
      .select()
      .from(schema.job)
      .orderBy(desc(schema.job.createdAt))
      .limit(100)
  }

  const [stats] = await db
    .select({
      pending: sql<number>`sum(case when status = 'pending' then 1 else 0 end)`,
      processing: sql<number>`sum(case when status = 'processing' then 1 else 0 end)`,
      completed: sql<number>`sum(case when status = 'completed' then 1 else 0 end)`,
      failed: sql<number>`sum(case when status = 'failed' then 1 else 0 end)`,
    })
    .from(schema.job)

  return {
    jobs,
    stats,
  }
})
