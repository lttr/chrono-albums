import { and, desc, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"

/** Categories in the user's projects, or in one of them, newest first. */
export function listCategories(
  userId: string,
  filter: { projectId?: string } = {},
) {
  return db
    .select({
      id: schema.category.id,
      name: schema.category.name,
      slug: schema.category.slug,
      projectId: schema.category.projectId,
    })
    .from(schema.category)
    .where(
      and(
        inArray(schema.category.projectId, projectIdsOfUser(userId)),
        filter.projectId
          ? eq(schema.category.projectId, filter.projectId)
          : undefined,
      ),
    )
    .orderBy(desc(schema.category.createdAt))
}
