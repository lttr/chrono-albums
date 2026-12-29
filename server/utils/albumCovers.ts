import { eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { effectiveDate } from "~~/server/utils/effectiveDate"

interface CoveredAlbum {
  id: string
  slug: string
  title: string
  month: number
  year: number
  sortOrder: "date" | "name" | null
}

/** Albums for public lists, with the first photo as the cover and media count. */
export async function withCovers(albums: CoveredAlbum[]) {
  const allMedia = await db
    .select({
      albumId: schema.media.albumId,
      slug: schema.media.slug,
      lqip: schema.media.lqip,
      dateTaken: effectiveDate,
      fileName: schema.media.fileName,
      createdAt: schema.media.createdAt,
    })
    .from(schema.media)
    .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
    .where(
      inArray(
        schema.media.albumId,
        albums.map(({ id }) => id),
      ),
    )
  const mediaByAlbum = Map.groupBy(allMedia, ({ albumId }) => albumId)

  return albums.map(({ sortOrder, id, slug, title, month, year }) => {
    const media = mediaByAlbum.get(id) ?? []
    const [cover] = media.toSorted((a, b) => {
      if (sortOrder === "name") {
        return a.fileName.localeCompare(b.fileName)
      }
      const aDate = a.dateTaken ?? a.createdAt.toISOString()
      const bDate = b.dateTaken ?? b.createdAt.toISOString()
      return aDate.localeCompare(bDate)
    })
    return {
      id,
      slug,
      title,
      month,
      year,
      coverThumbnail: cover ? `/m/${cover.slug}/thumb` : null,
      coverLqip: cover?.lqip ?? null,
      mediaCount: media.length,
    }
  })
}
