import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { afterEach, beforeEach, expect, it } from "vitest"

let dir: string
let database: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "migrate-"))
  database = join(dir, "db", "sqlite.db")
})
afterEach(() => rmSync(dir, { recursive: true }))

function migrate(migrationsDir: string) {
  return execFileSync(
    process.execPath,
    ["scripts/migrate.ts", database, migrationsDir],
    { encoding: "utf8", stdio: "pipe" },
  )
}

function query(sql: string) {
  const db = new DatabaseSync(database)
  const rows = db.prepare(sql).all()
  db.close()
  return rows
}

it("applies the project's migrations once", () => {
  const migrations = "server/db/migrations/sqlite"
  expect(migrate(migrations)).toContain("Applied migration 0000_")
  expect(query("select * from album")).toEqual([])
  expect(migrate(migrations)).toContain("0 migrations applied")
})

it("keeps child rows when a migration rebuilds the parent table", () => {
  writeFileSync(
    join(dir, "0000_init.sql"),
    `create table parent (id text primary key);
    create table child (parent_id text references parent(id) on delete cascade);
    insert into parent values ('p');
    insert into child values ('p');`,
  )
  writeFileSync(
    join(dir, "0001_rebuild.sql"),
    `PRAGMA foreign_keys=OFF;--> statement-breakpoint
    create table new_parent (id text primary key, name text);
    insert into new_parent (id) select id from parent;
    drop table parent;
    alter table new_parent rename to parent;--> statement-breakpoint
    PRAGMA foreign_keys=ON;`,
  )
  migrate(dir)
  expect(query("select parent_id from child")).toHaveLength(1)
})

it("rolls back a failed migration and exits with an error", () => {
  writeFileSync(
    join(dir, "0000_broken.sql"),
    "create table a (id text); insert into missing values (1);",
  )
  expect(() => migrate(dir)).toThrow(/0000_broken failed/)
  expect(query("select name from sqlite_master where name = 'a'")).toEqual([])
  expect(query("select name from _hub_migrations")).toEqual([])
})
