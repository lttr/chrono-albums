import { createError } from "nuxt/server"
import { and, asc, count, desc, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"

interface AlbumFilter {
  projectId?: string
  categoryId?: string
  year?: number
}

/** Albums in the user's projects that match the filter, newest first. */
export function listAlbums(userId: string, filter: AlbumFilter = {}) {
  return db
    .select({
      id: schema.album.id,
      slug: schema.album.slug,
      title: schema.album.title,
      month: schema.album.month,
      year: schema.album.year,
      createdAt: schema.album.createdAt,
      projectId: schema.album.projectId,
      categoryId: schema.album.categoryId,
      projectName: schema.project.name,
      categoryName: schema.category.name,
      mediaCount: count(schema.media.id),
    })
    .from(schema.album)
    .leftJoin(schema.project, eq(schema.album.projectId, schema.project.id))
    .leftJoin(schema.category, eq(schema.album.categoryId, schema.category.id))
    .leftJoin(schema.media, eq(schema.media.albumId, schema.album.id))
    .where(
      and(
        inArray(schema.album.projectId, projectIdsOfUser(userId)),
        filter.projectId
          ? eq(schema.album.projectId, filter.projectId)
          : undefined,
        filter.categoryId
          ? eq(schema.album.categoryId, filter.categoryId)
          : undefined,
        filter.year ? eq(schema.album.year, filter.year) : undefined,
      ),
    )
    .groupBy(schema.album.id)
    .orderBy(desc(schema.album.year), desc(schema.album.month))
}

/** Album with its media. Doesn't check access, see `checkAlbumMember`. */
export async function getAlbumWithMedia(id: string) {
  const albumDetails = await db
    .select({
      id: schema.album.id,
      slug: schema.album.slug,
      title: schema.album.title,
      month: schema.album.month,
      year: schema.album.year,
      createdAt: schema.album.createdAt,
      projectId: schema.album.projectId,
      categoryId: schema.album.categoryId,
      sortOrder: schema.album.sortOrder,
      projectName: schema.project.name,
      categoryName: schema.category.name,
    })
    .from(schema.album)
    .leftJoin(schema.project, eq(schema.album.projectId, schema.project.id))
    .leftJoin(schema.category, eq(schema.album.categoryId, schema.category.id))
    .where(eq(schema.album.id, id))
    .limit(1)

  if (!albumDetails.length) {
    throw createError({
      status: 404,
      message: "Album not found",
    })
  }

  const album = albumDetails[0]!
  const orderBy =
    album.sortOrder === "name"
      ? asc(schema.media.originalName)
      : asc(schema.media.dateTaken)

  const mediaItems = await db
    .select({
      id: schema.media.id,
      slug: schema.media.slug,
      fileName: schema.media.fileName,
      originalName: schema.media.originalName,
      mimeType: schema.media.mimeType,
      kind: schema.media.kind,
      width: schema.media.width,
      height: schema.media.height,
      dateTaken: schema.media.dateTaken,
      lqip: schema.media.lqip,
    })
    .from(schema.media)
    .where(eq(schema.media.albumId, id))
    .orderBy(orderBy)

  // Transform to slug-based URLs
  const mediaWithUrls = mediaItems.map((item) =>
    Object.assign(item, {
      thumbnailUrl: `/m/${item.slug}/thumb`,
      fullUrl: `/m/${item.slug}`,
      originalUrl: `/m/${item.slug}/original`,
    }),
  )

  return {
    album,
    media: mediaWithUrls,
  }
}
