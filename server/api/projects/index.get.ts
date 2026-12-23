import { defineEventHandler } from "nuxt/server"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"
import { desc, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import type { Project } from "~~/shared/types/db"

export type GetProject = Pick<Project, "id" | "name" | "slug">

export default defineEventHandler(async (event): Promise<GetProject[]> => {
  const session = await requireAuthSession(event)

  return db
    .select({
      id: schema.project.id,
      name: schema.project.name,
      slug: schema.project.slug,
    })
    .from(schema.project)
    .where(inArray(schema.project.id, projectIdsOfUser(session.user.id)))
    .orderBy(desc(schema.project.createdAt))
})
