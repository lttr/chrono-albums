import { createError } from "nuxt/server"
import { and, eq, inArray, ne, sql } from "drizzle-orm"
import { db, schema } from "hub:db"
import { insertPeople } from "~~/server/utils/people"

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

/**
 * Move media to another album. In another project they are linked to its people
 * of the same names. Doesn't check access, see `checkAlbumMember`.
 */
export async function moveMedia(ids: string[], targetAlbumId: string) {
  const { mediaPerson, person } = schema
  const target = await db
    .select({ projectId: schema.album.projectId })
    .from(schema.album)
    .where(eq(schema.album.id, targetAlbumId))
    .get()
  if (!target) {
    throw createError({ status: 404, message: "Album not found" })
  }
  const { projectId } = target
  const people = await db
    .selectDistinct({ name: person.name })
    .from(mediaPerson)
    .innerJoin(person, eq(person.id, mediaPerson.personId))
    .where(
      and(inArray(mediaPerson.mediaId, ids), ne(person.projectId, projectId)),
    )

  await db.batch([
    db
      .update(schema.media)
      .set({ albumId: targetAlbumId })
      .where(inArray(schema.media.id, ids)),
    ...insertPeople(
      projectId,
      people.map(({ name }) => name),
    ),
    db
      .update(mediaPerson)
      .set({
        // Aliases, because Drizzle leaves out the table names in an update
        personId: sql`(
          select target.id from person as target
          join person as source on source.name = target.name
          where source.id = media_person.personId
            and target.projectId = ${projectId}
        )`,
      })
      .where(inArray(mediaPerson.mediaId, ids)),
  ])
}
