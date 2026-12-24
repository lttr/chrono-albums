import { defineEventHandler } from "nuxt/server"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { listProjects } from "~~/server/utils/projects"

export default defineEventHandler(async (event) => {
  const session = await requireAuthSession(event)
  return listProjects(session.user.id)
})
