import { sql } from "drizzle-orm"
import { db, schema } from "hub:db"
import { generateSlug } from "~~/server/utils/slug"

/** Statements for a batch that add the missing people to a project. */
export function insertPeople(projectId: string, names: string[]) {
  return chunks(names).map((part) =>
    db
      .insert(schema.person)
      .values(
        part.map((name) => ({
          id: crypto.randomUUID(),
          projectId,
          name,
          slug: generateSlug(),
        })),
      )
      .onConflictDoNothing({
        target: [schema.person.projectId, schema.person.name],
      }),
  )
}

/** ID of a person who may be created earlier in the same batch. */
export function personIdByName(projectId: string, name: string) {
  return sql<string>`(select id from person where projectId = ${projectId} and name = ${name})`
}

const CHUNK_SIZE = 1000

/** Rows split so that no statement has too many values for SQLite. */
export function chunks<T>(rows: T[]) {
  return Array.from({ length: Math.ceil(rows.length / CHUNK_SIZE) }, (_, i) =>
    rows.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
  )
}
