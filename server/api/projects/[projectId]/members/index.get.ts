import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { requireProjectMember } from "~~/server/utils/projectAccess"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"

export interface ProjectMember {
  userId: string
  name: string
  email: string
  role: "owner" | "member"
  createdAt: number
}

export default defineEventHandler(async (event): Promise<ProjectMember[]> => {
  const projectId = getRouterParam(event, "projectId")

  if (!projectId) {
    throw createError({
      status: 400,
      message: "Project ID is required",
    })
  }

  await requireProjectMember(event, projectId)

  // Get all members with user info
  const members = await db
    .select({
      userId: schema.projectMembership.userId,
      name: schema.user.name,
      email: schema.user.email,
      role: schema.projectMembership.role,
      createdAt: schema.projectMembership.createdAt,
    })
    .from(schema.projectMembership)
    .innerJoin(schema.user, eq(schema.projectMembership.userId, schema.user.id))
    .where(eq(schema.projectMembership.projectId, projectId))

  return members.map((m) => ({
    userId: m.userId,
    name: m.name,
    email: m.email,
    role: m.role,
    createdAt: m.createdAt.getTime(),
  }))
})
