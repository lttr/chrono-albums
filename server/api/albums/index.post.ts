import { defineEventHandler, createError, readValidatedBody } from "nuxt/server"
import { db, schema } from "hub:db"
import { albumInsertSchema } from "~~/server/db/schema"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { generateSlug } from "~~/server/utils/slug"

const AlbumCreateSchema = albumInsertSchema

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)
  const body = await readValidatedBody(event, AlbumCreateSchema)

  try {
    const slug = generateSlug()

    await db
      .insert(schema.album)
      .values({ ...body, slug })
      .onConflictDoNothing({ target: schema.album.id })

    return {
      id: body.id,
      success: true,
    }
  } catch (error) {
    console.error("Failed to create album:", error)
    throw createError({
      status: 500,
      statusText: "Failed to create album",
      data: error instanceof Error ? { message: error.message } : undefined,
    })
  }
})
