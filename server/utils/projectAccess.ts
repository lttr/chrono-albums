import { createError } from "nuxt/server"
import { and, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { requireAuthSession } from "~~/server/utils/mockAuth"

type AuthEvent = Parameters<typeof requireAuthSession>[0]

/** Respond with 403 unless the user is a member of the project (owner included). */
export async function checkProjectMember(userId: string, projectId: string) {
  if (!(await getProjectRole(userId, projectId))) {
    throw createError({ status: 403, message: "Access denied" })
  }
}

/** Like `checkProjectMember`, but only the owner passes. */
export async function checkProjectOwner(userId: string, projectId: string) {
  if ((await getProjectRole(userId, projectId)) !== "owner") {
    throw createError({
      status: 403,
      message: "Only the project owner can do this",
    })
  }
}

/** Like `checkProjectMember`, for the project the album belongs to. */
export async function checkAlbumMember(userId: string, albumId: string) {
  await checkProjectMember(userId, await projectIdOfAlbum(albumId))
}

/** ID of the project the album belongs to; 404 when there is no such album. */
export async function projectIdOfAlbum(albumId: string) {
  const album = await db
    .select({ projectId: schema.album.projectId })
    .from(schema.album)
    .where(eq(schema.album.id, albumId))
    .get()
  if (!album) {
    throw createError({ status: 404, message: "Album not found" })
  }
  return album.projectId
}

/** Like `checkProjectMember`, for the project the category belongs to. */
export async function checkCategoryMember(userId: string, categoryId: string) {
  const category = await db
    .select({ projectId: schema.category.projectId })
    .from(schema.category)
    .where(eq(schema.category.id, categoryId))
    .get()
  if (!category) {
    throw createError({ status: 404, message: "Category not found" })
  }
  await checkProjectMember(userId, category.projectId)
}

/**
 * Get the auth session of a project member (owner included), or respond with
 * 401 without a session and 403 for everyone else.
 */
export async function requireProjectMember(
  event: AuthEvent,
  projectId: string,
) {
  const session = await requireAuthSession(event)
  await checkProjectMember(session.user.id, projectId)
  return session
}

/** Like `requireProjectMember`, but only the owner passes. */
export async function requireProjectOwner(event: AuthEvent, projectId: string) {
  const session = await requireAuthSession(event)
  await checkProjectOwner(session.user.id, projectId)
  return session
}

/** Like `requireProjectMember`, for the project the album belongs to. */
export async function requireAlbumMember(event: AuthEvent, albumId: string) {
  // Before the lookup, so visitors can't find out which albums exist
  const session = await requireAuthSession(event)
  await checkAlbumMember(session.user.id, albumId)
  return session
}

/** Like `requireProjectMember`, for the project the category belongs to. */
export async function requireCategoryMember(
  event: AuthEvent,
  categoryId: string,
) {
  // Before the lookup, so visitors can't find out which categories exist
  const session = await requireAuthSession(event)
  await checkCategoryMember(session.user.id, categoryId)
  return session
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
