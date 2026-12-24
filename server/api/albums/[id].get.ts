import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { getAlbumWithMedia } from "~~/server/utils/albums"
import { requireAlbumMember } from "~~/server/utils/projectAccess"

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")

  if (!id) {
    throw createError({
      status: 400,
      message: "Album ID is required",
    })
  }

  await requireAlbumMember(event, id)
  return getAlbumWithMedia(id)
})
