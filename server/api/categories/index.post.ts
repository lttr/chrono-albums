import { defineEventHandler, readValidatedBody } from "nuxt/server"
import { categoryInsertSchema } from "~~/server/db/schema"
import { createCategory } from "~~/server/utils/categories"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { requireProjectMember } from "~~/server/utils/projectAccess"

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)
  const body = await readValidatedBody(event, categoryInsertSchema)
  await requireProjectMember(event, body.projectId)

  const { id } = await createCategory(body)
  return { id, success: true }
})
