import {
  defineEventHandler,
  createError,
  getRouterParam,
  readValidatedBody,
} from "nuxt/server"
import { requireProjectOwner } from "~~/server/utils/projectAccess"
import { updateProject } from "~~/server/utils/projects"
import { ProjectFormSchema } from "~~/shared/types/projects"

export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, "projectId")
  if (!projectId) {
    throw createError({
      status: 400,
      message: "Project ID is required",
    })
  }

  await requireProjectOwner(event, projectId)
  const changes = await readValidatedBody(event, ProjectFormSchema)
  return updateProject(projectId, changes)
})
