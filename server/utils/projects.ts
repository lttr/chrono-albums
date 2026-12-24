import { desc, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"

/** The user's projects, newest first. */
export function listProjects(userId: string) {
  return db
    .select({
      id: schema.project.id,
      name: schema.project.name,
      slug: schema.project.slug,
    })
    .from(schema.project)
    .where(inArray(schema.project.id, projectIdsOfUser(userId)))
    .orderBy(desc(schema.project.createdAt))
}
