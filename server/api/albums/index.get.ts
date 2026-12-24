import { defineEventHandler } from "nuxt/server"
import { listAlbums } from "~~/server/utils/albums"
import { requireAuthSession } from "~~/server/utils/mockAuth"

export default defineEventHandler(async (event) => {
  const session = await requireAuthSession(event)
  return listAlbums(session.user.id)
})
