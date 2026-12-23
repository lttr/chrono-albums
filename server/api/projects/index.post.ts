import { defineEventHandler, createError, readValidatedBody } from "nuxt/server"
import { db, schema } from "hub:db"
import { projectInsertSchema } from "~~/server/db/schema"
import { requireAuthSession } from "~~/server/utils/mockAuth"
import { generateSlug } from "~~/server/utils/slug"

export default defineEventHandler(async (event) => {
  await requireAuthSession(event)
  const body = await readValidatedBody(event, projectInsertSchema)

  try {
    const result = await db
      .insert(schema.project)
      .values({ ...body, id: crypto.randomUUID(), slug: generateSlug() })
      .returning({
        id: schema.project.id,
      })
    const inserted = result[0]
    if (!inserted) {
      throw new Error("Insert returned no result")
    }
    return {
      id: inserted.id,
      success: true,
    }
  } catch (error) {
    console.error("Error creating project:", error)
    throw createError({
      status: 500,
      message: "Failed to create project",
      data: error instanceof Error ? { message: error.message } : undefined,
    })
  }
})
