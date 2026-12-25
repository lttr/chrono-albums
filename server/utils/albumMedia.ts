import { createError } from "nuxt/server"
import { and, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"

/** Media of an album by ID, in the order of the IDs; 404 if one isn't there. */
export async function getMediaOfAlbum(albumId: string, ids: string[]) {
  const rows = await db
    .select({
      id: schema.media.id,
      originalName: schema.media.originalName,
      thumbnailPath: schema.media.thumbnailPath,
    })
    .from(schema.media)
    .where(
      and(eq(schema.media.albumId, albumId), inArray(schema.media.id, ids)),
    )
  const byId = new Map(rows.map((row) => [row.id, row]))
  return ids.map((id) => {
    const media = byId.get(id)
    if (!media) {
      throw createError({
        status: 404,
        message: `Media ${id} is not in this album`,
      })
    }
    return media
  })
}

/** Move media to another album. Doesn't check access, see `checkAlbumMember`. */
export async function moveMedia(ids: string[], targetAlbumId: string) {
  await db
    .update(schema.media)
    .set({ albumId: targetAlbumId })
    .where(inArray(schema.media.id, ids))
}
