import { readdir, readFile } from "node:fs/promises"
import { createClient } from "@libsql/client"
import { expect, it } from "vitest"

const dir = "server/db/migrations/sqlite"
const invitationMigration = "0008_tough_imperial_guard.sql"

it("ends only the sessions of users without a project", async () => {
  const client = createClient({ url: ":memory:" })
  const files = (await readdir(dir)).filter((file) => file.endsWith(".sql"))
  const before = files.toSorted().filter((file) => file < invitationMigration)
  const scripts = await Promise.all(
    [...before, invitationMigration].map((file) =>
      readFile(`${dir}/${file}`, "utf8"),
    ),
  )
  const migration = scripts.pop()!
  await client.executeMultiple(scripts.join(";\n"))
  await client.executeMultiple(`
    insert into auth_user (id, name, email) values
      ('member', 'M', 'm@example.com'), ('stranger', 'S', 's@example.com');
    insert into project (id, name, slug) values ('p', 'P', 'p');
    insert into project_membership (project_id, user_id, role) values ('p', 'member', 'owner');
    insert into auth_session (id, token, user_id, expires_at) values
      ('s1', 's1', 'member', 1), ('s2', 's2', 'stranger', 1);
  `)
  await client.executeMultiple(migration)

  const { rows } = await client.execute("select user_id from auth_session")
  expect(rows.map((row) => row.user_id)).toEqual(["member"])
  client.close()
})
