/**
 * Applies pending migrations in production, where the image has only the build
 * output and no node_modules. Tracks them in the same table as `nuxt db migrate`.
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { DatabaseSync } from "node:sqlite"

const [
  databasePath = ".data/db/sqlite.db",
  migrationsDir = ".output/server/db/migrations/sqlite",
] = process.argv.slice(2)

const files = readdirSync(migrationsDir)
  .filter((file) => file.endsWith(".sql"))
  .toSorted()

mkdirSync(dirname(databasePath), { recursive: true })
const db = new DatabaseSync(databasePath, {
  // SQLite ignores `PRAGMA foreign_keys` inside a transaction, so a migration
  // that rebuilds a table would cascade its deletes
  enableForeignKeyConstraints: false,
  // The previous container still uses the database during a deploy
  timeout: 10_000,
})

db.exec(`CREATE TABLE IF NOT EXISTS _hub_migrations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)`)

const applied = new Set(
  db
    .prepare("SELECT name FROM _hub_migrations")
    .all()
    .map((row) => row.name),
)
const pending = files
  .map((file) => file.replace(/\.sql$/, ""))
  .filter((name) => !applied.has(name))

for (const name of pending) {
  const sql = readFileSync(join(migrationsDir, `${name}.sql`), "utf8")
  db.exec("BEGIN IMMEDIATE")
  try {
    db.exec(sql)
    db.prepare("INSERT INTO _hub_migrations (name) VALUES (?)").run(name)
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw new Error(`Migration ${name} failed`, { cause: error })
  }
  console.log(`Applied migration ${name}`)
}

console.log(`Database is up to date, ${pending.length} migrations applied`)
db.close()
