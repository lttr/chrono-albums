import { createError } from "nuxt/server"
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  like,
  lt,
  type SQL,
} from "drizzle-orm"
import { db, schema } from "hub:db"
import { effectiveDate } from "~~/server/utils/effectiveDate"
import { mediaAcrossAlbums, withUrls } from "~~/server/utils/mediaList"
import type { SearchQuery, SearchScope } from "~~/shared/types/search"
import { pragueToUtc, pragueYear } from "~~/shared/utils/pragueTime"
import { searchWords } from "~~/shared/utils/searchText"

export const SEARCH_PAGE_SIZE = 200

/** Condition for media of the project or album; 404 when it doesn't exist. */
async function findScope({ project, album }: SearchScope) {
  if (album !== undefined) {
    const found = await db
      .select({ id: schema.album.id, sortOrder: schema.album.sortOrder })
      .from(schema.album)
      .where(eq(schema.album.slug, album))
      .get()
    if (!found) {
      throw createError({ status: 404, message: "Album not found" })
    }
    return {
      where: eq(schema.album.id, found.id),
      orderBy:
        found.sortOrder === "name" ? [asc(schema.media.originalName)] : [],
    }
  }
  const found = await db
    .select({ id: schema.project.id })
    .from(schema.project)
    .where(eq(schema.project.slug, project ?? ""))
    .get()
  if (!found) {
    throw createError({ status: 404, message: "Project not found" })
  }
  return { where: eq(schema.album.projectId, found.id), orderBy: [] }
}

/** One page of media in the scope that match all the filters. */
export async function searchMedia(query: SearchQuery) {
  const scope = await findScope(query)
  const words = searchWords(query.q ?? "")
  if (query.q && words.length === 0) {
    // Only punctuation, which no text has
    return { total: 0, media: [] }
  }

  const where = and(
    scope.where,
    // Words have only letters and digits, so no wildcards
    ...words.map((word) => like(schema.mediaInfo.searchText, `% ${word}%`)),
    query.place ? eq(schema.mediaInfo.place, query.place) : undefined,
    query.year ? takenInYear(query.year) : undefined,
    query.person
      ? inArray(
          schema.media.id,
          db
            .select({ id: schema.mediaPerson.mediaId })
            .from(schema.mediaPerson)
            .innerJoin(
              schema.person,
              eq(schema.person.id, schema.mediaPerson.personId),
            )
            .where(eq(schema.person.name, query.person)),
        )
      : undefined,
  )
  const [counted, media] = await Promise.all([
    db
      .select({ total: count() })
      .from(schema.media)
      .innerJoin(schema.album, eq(schema.album.id, schema.media.albumId))
      .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
      .where(where)
      .get(),
    mediaAcrossAlbums(where, scope.orderBy)
      .limit(SEARCH_PAGE_SIZE)
      .offset(query.offset),
  ])
  return { total: counted?.total ?? 0, media: media.map(withUrls) }
}

function takenInYear(year: number): SQL | undefined {
  return and(
    gte(effectiveDate, pragueToUtc(`${year}-01-01T00:00:00`)),
    lt(effectiveDate, pragueToUtc(`${year + 1}-01-01T00:00:00`)),
  )
}

function placesAndDates() {
  return db
    .selectDistinct({ place: schema.mediaInfo.place, date: effectiveDate })
    .from(schema.media)
    .innerJoin(schema.album, eq(schema.album.id, schema.media.albumId))
    .leftJoin(schema.mediaInfo, eq(schema.mediaInfo.mediaId, schema.media.id))
}

/** Values of the filters that find something in the scope. */
export async function listFilters(scopeQuery: SearchScope) {
  const { where } = await findScope(scopeQuery)
  const [people, places, dates] = await Promise.all([
    listPeople(where),
    placesAndDates().where(and(where, isNotNull(schema.mediaInfo.place))),
    placesAndDates().where(and(where, isNotNull(effectiveDate))),
  ])
  const inCzech = new Intl.Collator("cs").compare
  return {
    people: people.map(({ name }) => name).toSorted(inCzech),
    places: [...new Set(places.flatMap(({ place }) => place ?? []))].toSorted(
      inCzech,
    ),
    years: [
      ...new Set(dates.map(({ date }) => pragueYear(date ?? ""))),
    ].toSorted((a, b) => b - a),
  }
}

/** People on the photos that match, the ones with the most photos first. */
export function listPeople(where: SQL) {
  const photos = count()
  return db
    .select({
      name: schema.person.name,
      slug: schema.person.slug,
      count: photos,
    })
    .from(schema.person)
    .innerJoin(
      schema.mediaPerson,
      eq(schema.mediaPerson.personId, schema.person.id),
    )
    .innerJoin(schema.media, eq(schema.media.id, schema.mediaPerson.mediaId))
    .innerJoin(schema.album, eq(schema.album.id, schema.media.albumId))
    .where(and(where, eq(schema.album.projectId, schema.person.projectId)))
    .groupBy(schema.person.id)
    .orderBy(desc(photos), asc(schema.person.name))
}
