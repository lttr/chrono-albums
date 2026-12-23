import { createError } from "nuxt/server"
import { and, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireAuthSession } from "~~/server/utils/mockAuth"

type AuthEvent = Parameters<typeof requireAuthSession>[0]

/**
 * Get the auth session of a project member (owner included), or respond with
 * 401 without a session and 403 for everyone else.
 */
export async function requireProjectMember(
  event: AuthEvent,
  projectId: string,
) {
  const session = await requireAuthSession(event)
  if (!(await getProjectRole(session.user.id, projectId))) {
    throw createError({ status: 403, message: "Access denied" })
  }
  return session
}

/** Like `requireProjectMember`, but only the owner passes. */
export async function requireProjectOwner(event: AuthEvent, projectId: string) {
  const session = await requireAuthSession(event)
  if ((await getProjectRole(session.user.id, projectId)) !== "owner") {
    throw createError({
      status: 403,
      message: "Only the project owner can do this",
    })
  }
  return session
}

/** Like `requireProjectMember`, for the project the album belongs to. */
export async function requireAlbumMember(event: AuthEvent, albumId: string) {
  // Before the lookup, so visitors can't find out which albums exist
  await requireAuthSession(event)

  const album = await db
    .select({ projectId: schema.album.projectId })
    .from(schema.album)
    .where(eq(schema.album.id, albumId))
    .get()
  if (!album) {
    throw createError({ status: 404, message: "Album not found" })
  }
  return requireProjectMember(event, album.projectId)
}

/** Subquery with the IDs of the user's projects, for use in `inArray()`. */
export function projectIdsOfUser(userId: string) {
  return db
    .select({ projectId: schema.projectMembership.projectId })
    .from(schema.projectMembership)
    .where(eq(schema.projectMembership.userId, userId))
}

async function getProjectRole(userId: string, projectId: string) {
  const membership = await db
    .select({ role: schema.projectMembership.role })
    .from(schema.projectMembership)
    .where(
      and(
        eq(schema.projectMembership.projectId, projectId),
        eq(schema.projectMembership.userId, userId),
      ),
    )
    .get()
  return membership?.role
}
