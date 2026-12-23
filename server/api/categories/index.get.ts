import { defineEventHandler } from "nuxt/server"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"
import { desc, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import type { Category } from "~~/shared/types/db"

export type GetCategory = Pick<Category, "id" | "name" | "slug" | "projectId">

export default defineEventHandler(async (event): Promise<GetCategory[]> => {
  const session = await requireAuthSession(event)

  return db
    .select({
      id: schema.category.id,
      name: schema.category.name,
      slug: schema.category.slug,
      projectId: schema.category.projectId,
    })
    .from(schema.category)
    .where(
      inArray(schema.category.projectId, projectIdsOfUser(session.user.id)),
    )
    .orderBy(desc(schema.category.createdAt))
})
