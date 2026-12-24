import { defineEventHandler } from "nuxt/server"
import { listCategories } from "~~/server/utils/categories"
import { requireAuthSession } from "~~/server/utils/mockAuth"

export default defineEventHandler(async (event) => {
  const session = await requireAuthSession(event)
  return listCategories(session.user.id)
})
