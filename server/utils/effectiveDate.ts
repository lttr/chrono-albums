import { sql } from "drizzle-orm"
import { schema } from "hub:db"

/**
 * The imported date of a photo, else the one from its file. The query needs a
 * left join of `media_info`.
 */
export const effectiveDate = sql<
  string | null
>`coalesce(${schema.mediaInfo.dateTaken}, ${schema.media.dateTaken})`
