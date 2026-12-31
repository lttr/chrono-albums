import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { and, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireProjectOwner } from "~~/server/utils/projectAccess"

export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, "projectId")
  const email = getRouterParam(event, "email", { decode: true })
  if (!projectId || !email) {
    throw createError({
      status: 400,
      message: "Project ID and email are required",
    })
  }
  await requireProjectOwner(event, projectId)

  const deleted = await db
    .delete(schema.projectInvitation)
    .where(
      and(
        eq(schema.projectInvitation.projectId, projectId),
        eq(schema.projectInvitation.email, email.toLowerCase()),
      ),
    )
    .returning()
  if (deleted.length === 0) {
    throw createError({ status: 404, message: "Invitation not found" })
  }
  return { success: true }
})
