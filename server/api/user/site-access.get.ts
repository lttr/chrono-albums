import { defineEventHandler } from "nuxt/server"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { isSiteOwner } from "~~/server/utils/siteAccess"

export default defineEventHandler(async (event) => {
  const session = await requireAuthSession(event)
  return { canCreateProjects: isSiteOwner(session.user.email) }
})
