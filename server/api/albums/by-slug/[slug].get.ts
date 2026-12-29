import { defineEventHandler, createError, getRouterParam } from "nuxt/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { albumOrder, listedMedia, withUrls } from "~~/server/utils/mediaList"

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug")

  if (!slug) {
    throw createError({
      status: 400,
      message: "Album slug is required",
    })
  }

  const albumDetails = await db
    .select({
      id: schema.album.id,
      slug: schema.album.slug,
      title: schema.album.title,
      month: schema.album.month,
      year: schema.album.year,
      createdAt: schema.album.createdAt,
      sortOrder: schema.album.sortOrder,
      projectName: schema.project.name,
      projectSlug: schema.project.slug,
      categoryName: schema.category.name,
      categorySlug: schema.category.slug,
    })
    .from(schema.album)
    .leftJoin(schema.project, eq(schema.album.projectId, schema.project.id))
    .leftJoin(schema.category, eq(schema.album.categoryId, schema.category.id))
    .where(eq(schema.album.slug, slug))
    .limit(1)

  if (!albumDetails.length) {
    throw createError({
      status: 404,
      message: "Album not found",
    })
  }

  const album = albumDetails[0]!
  const mediaItems = await db
    .select(listedMedia)
    .from(schema.media)
    .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
    .where(eq(schema.media.albumId, album.id))
    .orderBy(albumOrder(album.sortOrder))

  return {
    album,
    media: mediaItems.map(withUrls),
  }
})
