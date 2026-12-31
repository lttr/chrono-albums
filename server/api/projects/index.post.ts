import { defineEventHandler, createError, readValidatedBody } from "nuxt/server"
import { db, schema } from "hub:db"
import { projectInsertSchema } from "~~/server/db/schema"
import { requireSiteOwner } from "~~/server/utils/siteAccess"
import { generateSlug } from "~~/server/utils/slug"

export default defineEventHandler(async (event) => {
  const session = await requireSiteOwner(event)
  const body = await readValidatedBody(event, projectInsertSchema)

  try {
    const id = crypto.randomUUID()

    // A batch is one transaction, so no project is left without an owner
    await db.batch([
      db.insert(schema.project).values({ ...body, id, slug: generateSlug() }),
      db.insert(schema.projectMembership).values({
        userId: session.user.id,
        projectId: id,
        role: "owner",
      }),
    ])

    return {
      id,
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
