import { createError, useRuntimeConfig } from "nuxt/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { isMockAuthEnabled, requireAuthSession } from "~~/server/utils/mockAuth"

type AuthEvent = Parameters<typeof requireAuthSession>[0]

/** The site owner is the user with NUXT_OWNER_EMAIL; nobody when it is empty. */
export function isSiteOwner(email: string) {
  if (isMockAuthEnabled()) {
    return true
  }
  const ownerEmail = useRuntimeConfig().ownerEmail.trim().toLowerCase()
  return ownerEmail !== "" && email.toLowerCase() === ownerEmail
}

/** Get the auth session of the site owner, or respond with 401 or 403. */
export async function requireSiteOwner(event: AuthEvent) {
  const session = await requireAuthSession(event)
  if (!isSiteOwner(session.user.email)) {
    throw createError({
      status: 403,
      message: "Only the site owner can do this",
    })
  }
  return session
}

/** Only the site owner, project members and invited people can sign in. */
export async function canSignIn(address: string) {
  const email = address.toLowerCase()
  if (isSiteOwner(email)) {
    return true
  }
  const membership = await db
    .select({ projectId: schema.projectMembership.projectId })
    .from(schema.projectMembership)
    .innerJoin(schema.user, eq(schema.projectMembership.userId, schema.user.id))
    .where(eq(schema.user.email, email))
    .get()
  if (membership) {
    return true
  }
  const invitation = await db
    .select({ projectId: schema.projectInvitation.projectId })
    .from(schema.projectInvitation)
    .where(eq(schema.projectInvitation.email, email))
    .get()
  return invitation !== undefined
}

/** Turn the user's invitations into memberships. */
export async function acceptInvitations(userId: string) {
  const invitations = await db
    .select({
      email: schema.projectInvitation.email,
      projectId: schema.projectInvitation.projectId,
    })
    .from(schema.projectInvitation)
    .innerJoin(
      schema.user,
      eq(schema.projectInvitation.email, schema.user.email),
    )
    .where(eq(schema.user.id, userId))
  const [first] = invitations
  if (!first) {
    return
  }
  await db.batch([
    db
      .insert(schema.projectMembership)
      .values(
        invitations.map(({ projectId }) => ({
          userId,
          projectId,
          role: "member" as const,
        })),
      )
      .onConflictDoNothing(),
    db
      .delete(schema.projectInvitation)
      .where(eq(schema.projectInvitation.email, first.email)),
  ])
}
