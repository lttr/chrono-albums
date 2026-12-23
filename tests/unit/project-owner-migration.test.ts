import { readdir, readFile } from "node:fs/promises"
import { createClient } from "@libsql/client"
import { expect, it } from "vitest"

const dir = "server/db/migrations/sqlite"
const ownerMigration = "0006_careless_violations.sql"

it("leaves every project with exactly one owner", async () => {
  const client = createClient({ url: ":memory:" })
  const files = (await readdir(dir)).filter((file) => file.endsWith(".sql"))
  const before = files.toSorted().filter((file) => file < ownerMigration)
  const scripts = await Promise.all(
    [...before, ownerMigration].map((file) =>
      readFile(`${dir}/${file}`, "utf8"),
    ),
  )
  const migration = scripts.pop()!
  await client.executeMultiple(scripts.join(";\n"))

  await client.executeMultiple(`
    insert into auth_user (id, name, email, created_at) values
      ('late', 'Late', 'late@example.com', 2), ('first', 'First', 'first@example.com', 1);
    insert into project (id, name, slug) values
      ('empty', 'E', 'e'), ('members', 'M', 'm'), ('owned', 'O', 'o'), ('two', 'T', 't');
    insert into project_membership (project_id, user_id, role, created_at) values
      ('members', 'first', 'member', 1), ('members', 'late', 'member', 1),
      ('owned', 'late', 'owner', 1),
      ('two', 'late', 'owner', 1), ('two', 'first', 'owner', 2);
  `)
  await client.executeMultiple(migration)

  const { rows } = await client.execute(
    "select project_id || ' ' || user_id || ' ' || role as line from project_membership order by line",
  )
  expect(rows.map((row) => row.line)).toEqual([
    "empty first owner",
    "members first owner",
    "members late member",
    "owned late owner",
    "two first member",
    "two late owner",
  ])
  await expect(
    client.execute(
      "insert into project_membership (project_id, user_id, role) values ('owned', 'first', 'owner')",
    ),
  ).rejects.toThrow(/UNIQUE/)
  client.close()
})
