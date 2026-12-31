import {
  defineEventHandler,
  createError,
  getRouterParam,
  readBody,
} from "nuxt/server"
import { requireProjectOwner } from "~~/server/utils/projectAccess"
import { eq, and } from "drizzle-orm"
import { db, schema } from "hub:db"
import { z } from "zod/v4"

const inviteSchema = z.object({
  // Better Auth stores emails in lower case
  email: z.email().toLowerCase(),
})

export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, "projectId")

  if (!projectId) {
    throw createError({
      status: 400,
      message: "Project ID is required",
    })
  }

  await requireProjectOwner(event, projectId)

  // Parse and validate body
  const body = await readBody(event)
  const parsed = inviteSchema.safeParse(body)

  if (!parsed.success) {
    throw createError({
      status: 400,
      message: "Invalid email address",
    })
  }

  const { email } = parsed.data

  // Find user by email
  const invitedUser = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.email, email))
    .get()

  if (!invitedUser) {
    const created = await db
      .insert(schema.projectInvitation)
      .values({ email, projectId })
      .onConflictDoNothing()
      .returning()
    if (created.length === 0) {
      throw createError({
        status: 409,
        message: "User is already invited to this project",
      })
    }
    return { success: true, email }
  }

  // Check if already a member
  const existingMembership = await db
    .select()
    .from(schema.projectMembership)
    .where(
      and(
        eq(schema.projectMembership.projectId, projectId),
        eq(schema.projectMembership.userId, invitedUser.id),
      ),
    )
    .get()

  if (existingMembership) {
    throw createError({
      status: 409,
      message: "User is already a member of this project",
    })
  }

  // Add membership
  await db.insert(schema.projectMembership).values({
    userId: invitedUser.id,
    projectId,
    role: "member",
  })

  return {
    success: true,
    userId: invitedUser.id,
    name: invitedUser.name,
    email: invitedUser.email,
  }
})
