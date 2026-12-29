import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { desc, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { withCovers } from "~~/server/utils/albumCovers"
import { listPeople } from "~~/server/utils/search"

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug")

  if (!slug) {
    throw createError({
      status: 400,
      message: "Project slug is required",
    })
  }

  const projectResult = await db
    .select()
    .from(schema.project)
    .where(eq(schema.project.slug, slug))
    .limit(1)

  if (!projectResult.length) {
    throw createError({
      status: 404,
      message: "Project not found",
    })
  }

  const project = projectResult[0]!
  const people = await listPeople(eq(schema.album.projectId, project.id))

  // Get categories for this project
  const categories = await db
    .select({
      id: schema.category.id,
      slug: schema.category.slug,
      name: schema.category.name,
    })
    .from(schema.category)
    .where(eq(schema.category.projectId, project.id))

  // If project has categories, return them
  if (categories.length > 0) {
    return {
      project: {
        id: project.id,
        slug: project.slug,
        name: project.name,
      },
      people,
      hasCategories: true,
      categories,
      albums: [],
    }
  }

  // Otherwise, return albums directly under project (no category)
  // Sorted by year/month descending (newer first)
  const albums = await db
    .select({
      id: schema.album.id,
      slug: schema.album.slug,
      title: schema.album.title,
      month: schema.album.month,
      year: schema.album.year,
      sortOrder: schema.album.sortOrder,
    })
    .from(schema.album)
    .where(eq(schema.album.projectId, project.id))
    .orderBy(desc(schema.album.year), desc(schema.album.month))

  if (albums.length === 0) {
    return {
      project: {
        id: project.id,
        slug: project.slug,
        name: project.name,
      },
      people,
      hasCategories: false,
      categories: [],
      albums: [],
    }
  }

  return {
    project: {
      id: project.id,
      slug: project.slug,
      name: project.name,
    },
    people,
    hasCategories: false,
    categories: [],
    albums: await withCovers(albums),
  }
})
