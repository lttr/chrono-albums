import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import { media } from "./media"

/** Person on the photos of one project; the import creates them. */
export const person = sqliteTable(
  "person",
  {
    id: text("id").primaryKey(),
    projectId: text("projectId").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
  },
  (table) => [
    uniqueIndex("idx_person_project_name").on(table.projectId, table.name),
  ],
)

export const mediaPerson = sqliteTable(
  "media_person",
  {
    mediaId: text("mediaId")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    personId: text("personId")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    /** Order in the photo, from left */
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.mediaId, table.personId] }),
    index("idx_media_person_personId").on(table.personId),
  ],
)
