import { asc, eq, sql, type SQL } from "drizzle-orm"
import { db, schema } from "hub:db"
import { effectiveDate } from "~~/server/utils/effectiveDate"

/** Columns of media in public lists. The query needs the `media_info` join. */
export const listedMedia = {
  id: schema.media.id,
  slug: schema.media.slug,
  fileName: schema.media.fileName,
  originalName: schema.media.originalName,
  mimeType: schema.media.mimeType,
  kind: schema.media.kind,
  width: schema.media.width,
  height: schema.media.height,
  dateTaken: effectiveDate,
  lqip: schema.media.lqip,
  // Video-specific fields
  processing: schema.media.processing,
  duration: schema.media.duration,
}

interface ListedMedia {
  slug: string
  kind: "image" | "video"
  processing: number | null
}

/** Add slug-based URLs, so no internal paths are exposed. */
export function withUrls<T extends ListedMedia>({ processing, ...item }: T) {
  return Object.assign(item, {
    thumbnailUrl: `/m/${item.slug}/thumb`,
    fullUrl: `/m/${item.slug}`,
    originalUrl: `/m/${item.slug}/original`,
    // Video-specific URLs
    posterUrl: item.kind === "video" ? `/m/${item.slug}/poster` : undefined,
    // Convert processing state to boolean for frontend
    processing: item.kind === "video" ? processing === 1 : undefined,
  })
}

/** Order of the media within one album. */
export function albumOrder(sortOrder: "date" | "name" | null) {
  return sortOrder === "name"
    ? asc(schema.media.originalName)
    : asc(effectiveDate)
}

/** Media from any albums by date; the ones without a date come last. */
export function mediaAcrossAlbums(where: SQL | undefined, orderBy: SQL[] = []) {
  return db
    .select({
      ...listedMedia,
      album: { title: schema.album.title, slug: schema.album.slug },
    })
    .from(schema.media)
    .innerJoin(schema.album, eq(schema.album.id, schema.media.albumId))
    .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
    .where(where)
    .orderBy(
      ...orderBy,
      sql`${effectiveDate} is null`,
      asc(effectiveDate),
      asc(schema.media.originalName),
      asc(schema.media.id),
    )
}
