import { createError } from "nuxt/server"
import { and, asc, count, desc, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { checkCategoryInProject } from "~~/server/utils/categories"
import { effectiveDate } from "~~/server/utils/effectiveDate"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"
import { generateSlug } from "~~/server/utils/slug"
import type { AlbumUpdate } from "~~/shared/types/albums"
import type { NewAlbum } from "~~/shared/types/db"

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
      : asc(effectiveDate)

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
      dateTaken: effectiveDate,
      importedFor: schema.mediaInfo.mediaId,
      lqip: schema.media.lqip,
    })
    .from(schema.media)
    .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
    .where(eq(schema.media.albumId, id))
    .orderBy(orderBy)

  // Transform to slug-based URLs
  const mediaWithUrls = mediaItems.map(({ importedFor, ...item }) =>
    Object.assign(item, {
      hasMetadata: importedFor !== null,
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

/**
 * Create an album, unless one with the ID exists. Doesn't check access, see
 * `checkProjectMember`.
 */
export async function createAlbum(values: NewAlbum) {
  if (values.categoryId) {
    await checkCategoryInProject(values.categoryId, values.projectId)
  }

  try {
    await db
      .insert(schema.album)
      .values({ ...values, slug: generateSlug() })
      // The uploader sends several files, and so the album, at once
      .onConflictDoNothing({ target: schema.album.id })
  } catch (error) {
    console.error("Failed to create album:", error)
    throw createError({
      status: 500,
      message: "Failed to create album",
      data: error instanceof Error ? { message: error.message } : undefined,
    })
  }
}

/** Change an album. Doesn't check access, see `checkAlbumMember`. */
export async function updateAlbum(id: string, changes: AlbumUpdate) {
  if (Object.keys(changes).length === 0) {
    throw createError({ status: 400, message: "Nothing to update" })
  }

  const album = await db
    .select({ projectId: schema.album.projectId })
    .from(schema.album)
    .where(eq(schema.album.id, id))
    .get()
  if (!album) {
    throw createError({ status: 404, message: "Album not found" })
  }
  if (changes.categoryId) {
    await checkCategoryInProject(changes.categoryId, album.projectId)
  }

  return db
    .update(schema.album)
    .set(changes)
    .where(eq(schema.album.id, id))
    .returning({
      id: schema.album.id,
      title: schema.album.title,
      month: schema.album.month,
      year: schema.album.year,
      categoryId: schema.album.categoryId,
      sortOrder: schema.album.sortOrder,
    })
    .get()
}
