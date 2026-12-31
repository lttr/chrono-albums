import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { requireProjectOwner } from "~~/server/utils/projectAccess"
import { canSignIn } from "~~/server/utils/siteAccess"
import { eq, and } from "drizzle-orm"
import { db, schema } from "hub:db"

export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, "projectId")
  const userId = getRouterParam(event, "userId")

  if (!projectId || !userId) {
    throw createError({
      status: 400,
      message: "Project ID and User ID are required",
    })
  }

  const session = await requireProjectOwner(event, projectId)

  // Cannot remove yourself
  if (userId === session.user.id) {
    throw createError({
      status: 400,
      message: "You cannot remove yourself from the project",
    })
  }

  // Check if target is a member
  const targetMembership = await db
    .select()
    .from(schema.projectMembership)
    .where(
      and(
        eq(schema.projectMembership.projectId, projectId),
        eq(schema.projectMembership.userId, userId),
      ),
    )
    .get()

  if (!targetMembership) {
    throw createError({
      status: 404,
      message: "Member not found",
    })
  }

  // Cannot remove another owner
  if (targetMembership.role === "owner") {
    throw createError({
      status: 403,
      message: "Cannot remove a project owner",
    })
  }

  // Remove membership
  await db
    .delete(schema.projectMembership)
    .where(
      and(
        eq(schema.projectMembership.projectId, projectId),
        eq(schema.projectMembership.userId, userId),
      ),
    )

  // Without a project they can't sign in again, so end their sessions too
  const user = await db
    .select({ email: schema.user.email })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .get()
  if (user && !(await canSignIn(user.email))) {
    await db.delete(schema.session).where(eq(schema.session.userId, userId))
  }

  return { success: true }
})
