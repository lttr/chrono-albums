import { sql } from "drizzle-orm"
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { project } from "./project"

/** Invitation of someone who hasn't signed in yet. The first sign-in turns it into a membership. */
export const projectInvitation = sqliteTable(
  "project_invitation",
  {
    /** In lower case, as Better Auth stores the emails of users */
    email: text("email").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.email, table.projectId] })],
)
