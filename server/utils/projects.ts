import { desc, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"
import type { ProjectForm } from "~~/shared/types/projects"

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

/** Change a project. Doesn't check access, see `checkProjectOwner`. */
export function updateProject(id: string, changes: ProjectForm) {
  return db
    .update(schema.project)
    .set(changes)
    .where(eq(schema.project.id, id))
    .returning({
      id: schema.project.id,
      name: schema.project.name,
      slug: schema.project.slug,
    })
    .get()
}
