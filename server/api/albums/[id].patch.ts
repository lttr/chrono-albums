import {
  defineEventHandler,
  createError,
  getRouterParam,
  readValidatedBody,
} from "nuxt/server"
import { updateAlbum } from "~~/server/utils/albums"
import { requireAlbumMember } from "~~/server/utils/projectAccess"
import { AlbumUpdateSchema } from "~~/shared/types/albums"

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")
  if (!id) {
    throw createError({
      status: 400,
      message: "Album ID is required",
    })
  }

  await requireAlbumMember(event, id)
  const changes = await readValidatedBody(event, AlbumUpdateSchema)
  return updateAlbum(id, changes)
})
