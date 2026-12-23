import { defineEventHandler, createError, readValidatedBody } from "nuxt/server"
import { and, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { albumInsertSchema } from "~~/server/db/schema"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import {
  requireAlbumMember,
  requireProjectMember,
} from "~~/server/utils/projectAccess"
import { generateSlug } from "~~/server/utils/slug"

const AlbumCreateSchema = albumInsertSchema

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)
  const body = await readValidatedBody(event, AlbumCreateSchema)
  await requireProjectMember(event, body.projectId)

  // The uploader sends the album again with every file
  const existing = await db
    .select({ id: schema.album.id })
    .from(schema.album)
    .where(eq(schema.album.id, body.id))
    .get()
  if (existing) {
    await requireAlbumMember(event, body.id)
    return { id: body.id, success: true }
  }

  if (body.categoryId) {
    const category = await db
      .select({ id: schema.category.id })
      .from(schema.category)
      .where(
        and(
          eq(schema.category.id, body.categoryId),
          eq(schema.category.projectId, body.projectId),
        ),
      )
      .get()
    if (!category) {
      throw createError({
        status: 400,
        message: "Category is not in this project",
      })
    }
  }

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
