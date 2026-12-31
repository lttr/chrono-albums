import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireProjectMember } from "~~/server/utils/projectAccess"

export interface ProjectInvitation {
  email: string
}

export default defineEventHandler(
  async (event): Promise<ProjectInvitation[]> => {
    const projectId = getRouterParam(event, "projectId")
    if (!projectId) {
      throw createError({ status: 400, message: "Project ID is required" })
    }
    await requireProjectMember(event, projectId)

    return db
      .select({ email: schema.projectInvitation.email })
      .from(schema.projectInvitation)
      .where(eq(schema.projectInvitation.projectId, projectId))
      .orderBy(schema.projectInvitation.createdAt)
  },
)
