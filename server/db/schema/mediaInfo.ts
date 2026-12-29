import { sql } from "drizzle-orm"
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { DATE_PRECISIONS } from "../../../shared/types/metadata"
import { media } from "./media"

/** Imported metadata of a photo. Only the import writes it, and always whole. */
export const mediaInfo = sqliteTable("media_info", {
  mediaId: text("mediaId")
    .primaryKey()
    .references(() => media.id, { onDelete: "cascade" }),
  description: text("description"),
  place: text("place"),
  region: text("region"),
  country: text("country"),
  /** ISO in UTC, like `media.dateTaken` */
  dateTaken: text("dateTaken"),
  datePrecision: text("datePrecision", { enum: DATE_PRECISIONS }),
  tags: text("tags", { mode: "json" }).$type<string[]>(),
  /** See `searchableText` */
  searchText: text("searchText").notNull(),
  importedAt: integer("importedAt", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
})
