import {
  defineEventHandler,
  createError,
  getRouterParam,
  readValidatedBody,
} from "nuxt/server"
import { requireAlbumMember } from "~~/server/utils/projectAccess"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { db, schema } from "hub:db"

const updateSchema = z.object({
  sortOrder: z.enum(["date", "name"]),
})

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")
  if (!id) {
    throw createError({
      status: 400,
      message: "Album ID is required",
    })
  }

  await requireAlbumMember(event, id)

  const body = await readValidatedBody(event, updateSchema)

  const result = await db
    .update(schema.album)
    .set({ sortOrder: body.sortOrder })
    .where(eq(schema.album.id, id))
    .returning({ id: schema.album.id, sortOrder: schema.album.sortOrder })

  if (!result.length) {
    throw createError({
      status: 404,
      message: "Album not found",
    })
  }

  return result[0]
})
