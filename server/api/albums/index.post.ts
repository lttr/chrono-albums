import { defineEventHandler, readValidatedBody } from "nuxt/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { albumInsertSchema } from "~~/server/db/schema"
import { createAlbum } from "~~/server/utils/albums"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import {
  requireAlbumMember,
  requireProjectMember,
} from "~~/server/utils/projectAccess"

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)
  const body = await readValidatedBody(event, albumInsertSchema)
  await requireProjectMember(event, body.projectId)

  // The uploader sends the album again with every file
  const existing = await db
    .select({ id: schema.album.id })
    .from(schema.album)
    .where(eq(schema.album.id, body.id))
    .get()
  if (existing) {
    await requireAlbumMember(event, body.id)
  } else {
    await createAlbum(body)
  }
  return { id: body.id, success: true }
})
