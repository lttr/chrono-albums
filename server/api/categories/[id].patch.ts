import {
  defineEventHandler,
  createError,
  getRouterParam,
  readValidatedBody,
} from "nuxt/server"
import { updateCategory } from "~~/server/utils/categories"
import { requireCategoryMember } from "~~/server/utils/projectAccess"
import { CategoryFormSchema } from "~~/shared/types/categories"

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")
  if (!id) {
    throw createError({
      status: 400,
      message: "Category ID is required",
    })
  }

  await requireCategoryMember(event, id)
  const changes = await readValidatedBody(event, CategoryFormSchema)
  return updateCategory(id, changes)
})
