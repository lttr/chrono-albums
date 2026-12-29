import { createError, defineEventHandler, getRouterParam } from "nuxt/server"
import { asc, eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { effectiveDate } from "~~/server/utils/effectiveDate"

/** What visitors can see about one photo or video. Tags are only for search. */
export default defineEventHandler(async (event) => {
  const { media, mediaInfo, mediaPerson, person, album } = schema
  const row = await db
    .select({
      id: media.id,
      slug: media.slug,
      kind: media.kind,
      fileName: media.fileName,
      originalName: media.originalName,
      dateTaken: effectiveDate,
      importedDate: mediaInfo.dateTaken,
      datePrecision: mediaInfo.datePrecision,
      description: mediaInfo.description,
      place: mediaInfo.place,
      region: mediaInfo.region,
      country: mediaInfo.country,
      lat: media.locationLat,
      lon: media.locationLon,
      exif: media.exif,
      albumTitle: album.title,
      albumSlug: album.slug,
    })
    .from(media)
    .innerJoin(album, eq(album.id, media.albumId))
    .leftJoin(mediaInfo, eq(mediaInfo.mediaId, media.id))
    .where(eq(media.slug, getRouterParam(event, "slug") ?? ""))
    .get()
  if (!row) {
    throw createError({ status: 404, message: "Media not found" })
  }

  const people = await db
    .select({ name: person.name, slug: person.slug })
    .from(mediaPerson)
    .innerJoin(person, eq(person.id, mediaPerson.personId))
    .where(eq(mediaPerson.mediaId, row.id))
    .orderBy(asc(mediaPerson.position))

  return {
    slug: row.slug,
    kind: row.kind,
    fileName: row.originalName ?? row.fileName,
    dateTaken: row.dateTaken,
    // The precision belongs to the imported date, a date from the file is exact
    datePrecision: row.importedDate
      ? (row.datePrecision ?? ("exact" as const))
      : ("exact" as const),
    description: row.description,
    place: row.place
      ? { name: row.place, region: row.region, country: row.country }
      : null,
    people,
    location:
      row.lat === null || row.lon === null
        ? null
        : { lat: row.lat, lon: row.lon },
    exif: row.exif ?? {},
    album: { title: row.albumTitle, slug: row.albumSlug },
  }
})
