import { createError } from "nuxt/server"
import { and, asc, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { matchMetadata } from "~~/server/utils/metadataMatch"
import { chunks, insertPeople, personIdByName } from "~~/server/utils/people"
import { importDateToUtc, type PhotoMetadata } from "~~/shared/types/metadata"
import { searchableText } from "~~/shared/utils/searchText"

/**
 * Replace the imported metadata of the photos that the entries match. Other
 * photos stay as they are. Doesn't check access, see `checkAlbumMember`.
 */
export async function importMetadata(
  albumId: string,
  entries: PhotoMetadata[],
  { dryRun }: { dryRun: boolean },
) {
  const album = await db
    .select({ projectId: schema.album.projectId })
    .from(schema.album)
    .where(eq(schema.album.id, albumId))
    .get()
  if (!album) {
    throw createError({ status: 404, message: "Album not found" })
  }
  const { projectId } = album
  const photos = await db
    .select({
      id: schema.media.id,
      fileName: schema.media.fileName,
      originalName: schema.media.originalName,
      contentHash: schema.media.contentHash,
      importedFor: schema.mediaInfo.mediaId,
    })
    .from(schema.media)
    .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
    .where(
      and(eq(schema.media.albumId, albumId), eq(schema.media.kind, "image")),
    )
    .orderBy(asc(schema.media.originalName))
  const { matches, unmatched, conflicts } = matchMetadata(photos, entries)

  const known = await db
    .select({ name: schema.person.name })
    .from(schema.person)
    .where(eq(schema.person.projectId, projectId))
  const knownNames = new Set(known.map(({ name }) => name))
  const newPeople = [
    ...new Set(matches.flatMap(({ entry }) => entry.people ?? [])),
  ].filter((name) => !knownNames.has(name))

  if (!dryRun && matches.length > 0) {
    const importedAt = new Date()
    const matchedPhotos = matches.flatMap(({ entry, photoIds }) =>
      photoIds.map((mediaId) => ({ mediaId, entry })),
    )
    const mediaIds = matchedPhotos.map(({ mediaId }) => mediaId)
    const info = matchedPhotos.map(({ mediaId, entry }) => ({
      mediaId,
      ...infoValues(entry),
      importedAt,
    }))
    const links = matchedPhotos.flatMap(({ mediaId, entry }) =>
      [...new Set(entry.people)].map((name, position) => ({
        mediaId,
        personId: personIdByName(projectId, name),
        position,
      })),
    )
    await db.batch([
      db
        .delete(schema.mediaInfo)
        .where(inArray(schema.mediaInfo.mediaId, mediaIds)),
      db
        .delete(schema.mediaPerson)
        .where(inArray(schema.mediaPerson.mediaId, mediaIds)),
      ...insertPeople(projectId, newPeople),
      ...chunks(info).map((rows) => db.insert(schema.mediaInfo).values(rows)),
      ...chunks(links).map((rows) =>
        db.insert(schema.mediaPerson).values(rows),
      ),
    ])
  }

  const matchedIds = new Set(matches.flatMap(({ photoIds }) => photoIds))
  return {
    matchedByContent: matches.filter(({ by }) => by === "content").length,
    matchedByName: matches
      .filter(({ by }) => by === "name")
      .map(({ entry }) => entryLabel(entry)),
    unmatched: unmatched.map(entryLabel),
    conflicts: conflicts.map(entryLabel),
    photosWithoutMetadata: photos
      .filter(({ id, importedFor }) => !importedFor && !matchedIds.has(id))
      .map(({ originalName, fileName }) => originalName ?? fileName),
    newPeople,
  }
}

function infoValues(entry: PhotoMetadata) {
  const { description, place, people = [], tags, date } = entry
  return {
    description,
    place: place?.name,
    region: place?.region,
    country: place?.country,
    dateTaken: date && importDateToUtc(date),
    datePrecision: date ? (entry.datePrecision ?? "exact") : undefined,
    tags,
    searchText: searchableText([
      description,
      ...people,
      place?.name,
      place?.region,
      place?.country,
      ...(tags ?? []),
    ]),
  }
}

function entryLabel({ fileName, sha256 }: PhotoMetadata) {
  return fileName ?? sha256 ?? ""
}
