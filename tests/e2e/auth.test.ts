import { createHmac } from "node:crypto"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { fetch, setup } from "@nuxt/test-utils/e2e"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"

const idSchema = z.object({ id: z.string() })
const uploadSchema = z.object({ originalPath: z.string() })

const secret = "e2e-only-secret-0123456789abcdef"
// User IDs, also used as their session tokens
const owner = "user-owner"
const member = "user-member"
const outsider = "user-outsider"
const cookie = cookieOf(owner)

const media1 = "00000000-0000-4000-8000-000000000001"
const media2 = "00000000-0000-4000-8000-000000000002"

// The database and uploads of the tests, so they never touch .data
const dataDir = await mkdtemp(join(tmpdir(), "chrono-albums-e2e-"))
// Not inline: the type of `nuxtConfig` in setup() lacks module options
const nuxtConfig = { sourcemap: false, hub: { dir: dataDir } }

function cookieOf(user: string) {
  const signature = createHmac("sha256", secret).update(user).digest("base64")
  return `better-auth.session_token=${encodeURIComponent(`${user}.${signature}`)}`
}

function send(path: string, init: RequestInit = {}) {
  return fetch(path, { method: "POST", redirect: "manual", ...init })
}

function sendJson(path: string, body: unknown, headers = {}) {
  return send(path, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  })
}

/** Call the API as a user; a body is sent as JSON. */
function as(user: string, method: string, path: string, body?: unknown) {
  return fetch(path, {
    method,
    redirect: "manual",
    headers: { cookie: cookieOf(user), "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function idsSeenBy(user: string, path: string) {
  const response = await as(user, "GET", path)
  expect(response.status).toBe(200)
  const items = z.array(idSchema).parse(await response.json())
  return items.map((item) => item.id)
}

async function upload(user: string, albumId: string, id: string) {
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer()
  const form = new FormData()
  form.set("id", id)
  form.set(
    "file",
    new File([new Uint8Array(image)], "a.jpg", { type: "image/jpeg" }),
  )
  return fetch(`/api/upload?albumId=${albumId}`, {
    method: "POST",
    headers: { cookie: cookieOf(user) },
    body: form,
  })
}

function uploadForm(id: string) {
  const form = new FormData()
  form.set("id", id)
  form.set("file", new File(["not an image"], "a.jpg", { type: "image/jpeg" }))
  return form
}

function newAlbum(values: object) {
  return {
    id: "a-new",
    title: "New",
    month: 1,
    year: 2020,
    projectId: "p1",
    ...values,
  }
}

function newMedia(id: string, albumId: string) {
  return {
    id,
    albumId,
    fileName: "a.jpg",
    kind: "image",
    mimeType: "image/jpeg",
  }
}

async function storedFiles(id: string) {
  const files = await readdir(dataDir, { recursive: true })
  return files.filter((file) => file.includes(id))
}

describe("API access", async () => {
  await setup({
    nuxtConfig,
    env: {
      NUXT_AUTH_SECRET: secret,
      // Set as in production; an http URL keeps the plain cookie name
      NUXT_PUBLIC_AUTH_URL: "http://localhost:3000",
      NUXT_PUBLIC_MOCK_AUTH: "false",
    },
  })

  beforeAll(async () => {
    const client = createClient({ url: `file:${dataDir}/db/sqlite.db` })
    await client.batch([
      ...[owner, member, outsider].flatMap((user) => [
        {
          sql: "insert into auth_user (id, name, email) values (?, ?, ?)",
          args: [user, user, `${user}@example.com`],
        },
        {
          sql: "insert into auth_session (id, token, user_id, expires_at) values (?, ?, ?, ?)",
          args: [user, user, user, Date.now() + 3_600_000],
        },
      ]),
      // Project p1 has an owner and a member, p2 belongs to the outsider
      "insert into project (id, name, slug) values ('p1', 'P1', 'p1'), ('p2', 'P2', 'p2')",
      `insert into project_membership (project_id, user_id, role) values
        ('p1', '${owner}', 'owner'), ('p1', '${member}', 'member'), ('p2', '${outsider}', 'owner')`,
      "insert into category (id, name, slug, projectId) values ('c1', 'C1', 'c1', 'p1'), ('c2', 'C2', 'c2', 'p2')",
      `insert into album (id, title, slug, month, year, projectId, categoryId) values
        ('a1', 'A1', 'a1', 1, 2020, 'p1', 'c1'), ('a2', 'A2', 'a2', 1, 2020, 'p2', 'c2')`,
      `insert into media (id, albumId, fileName, slug, kind, mimeType) values
        ('${media1}', 'a1', 'v.mp4', 'm1', 'video', 'video/mp4'), ('${media2}', 'a2', 'v.mp4', 'm2', 'video', 'video/mp4')`,
      // Completed and without a source file; a retry fails in the background
      `insert into job (id, media_id, type, status, source_path, target_path) values
        ('j1', '${media1}', 'video_transcode', 'completed', 'videos/none1', 'videos/out1'),
        ('j2', '${media2}', 'video_transcode', 'completed', 'videos/none2', 'videos/out2')`,
    ])
    client.close()
  })

  afterAll(() => rm(dataDir, { recursive: true, force: true }))

  it.each([
    ["POST", "/api/projects"],
    ["POST", "/api/categories"],
    ["POST", "/api/albums"],
    ["POST", "/api/media"],
    ["POST", "/api/upload"],
    ["GET", "/api/admin/jobs"],
    ["POST", "/api/admin/jobs/job-1/retry"],
  ])("%s %s returns 401 without a session", async (method, path) => {
    const response = await send(path, { method })
    expect(response.status).toBe(401)
  })

  it("stores no file from a rejected upload", async () => {
    const response = await send("/api/upload", { body: uploadForm("rejected") })
    expect(response.status).toBe(401)
    expect(await storedFiles("rejected")).toEqual([])
  })

  it.each(["/api/projects", "/api/categories", "/api/albums", "/api/media"])(
    "%s returns 400 for invalid input",
    async (path) => {
      const response = await sendJson(path, {}, { cookie })
      expect(response.status).toBe(400)
    },
  )

  it("creates a project with a session", async () => {
    const response = await sendJson("/api/projects", { name: "P" }, { cookie })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ success: true })
  })

  it("lists jobs with a session", async () => {
    const response = await send("/api/admin/jobs", {
      method: "GET",
      headers: { cookie },
    })
    expect(response.status).toBe(200)
  })

  it("sends only visitors without a session to the login page", async () => {
    const visitor = await send("/admin", { method: "GET" })
    expect(visitor.headers.get("location")).toContain("/login")

    const user = await send("/admin", { method: "GET", headers: { cookie } })
    expect(user.status).toBe(200)
  })

  it.each([
    ["GET", "/api/projects"],
    ["GET", "/api/categories"],
    ["GET", "/api/albums"],
    ["GET", "/api/albums/a1"],
    ["PATCH", "/api/albums/a1"],
    ["GET", "/api/projects/p1/members"],
  ])("%s %s returns 401 without a session", async (method, path) => {
    const response = await send(path, { method })
    expect(response.status).toBe(401)
  })

  it.each([owner, member])("%s sees only the project's data", async (user) => {
    const projects = await idsSeenBy(user, "/api/projects")
    expect(projects).toContain("p1")
    expect(projects).not.toContain("p2")
    expect(await idsSeenBy(user, "/api/categories")).toEqual(["c1"])
    expect(await idsSeenBy(user, "/api/albums")).toEqual(["a1"])

    const jobs = await as(user, "GET", "/api/admin/jobs")
    expect(await jobs.json()).toMatchObject({
      jobs: [{ id: "j1" }],
      stats: { completed: 1 },
    })
  })

  it("returns empty lists to a user without projects", async () => {
    const client = createClient({ url: `file:${dataDir}/db/sqlite.db` })
    await client.batch([
      "insert into auth_user (id, name, email) values ('user-new', 'New', 'new@example.com')",
      {
        sql: "insert into auth_session (id, token, user_id, expires_at) values ('user-new', 'user-new', 'user-new', ?)",
        args: [Date.now() + 3_600_000],
      },
    ])
    client.close()

    expect(await idsSeenBy("user-new", "/api/projects")).toEqual([])
    expect(await idsSeenBy("user-new", "/api/albums")).toEqual([])
  })

  // Expected status for the owner, a member and an outsider
  it.each<[string, string, unknown, number, number, number]>([
    ["GET", "/api/albums/a1", undefined, 200, 200, 403],
    ["PATCH", "/api/albums/a1", { sortOrder: "name" }, 200, 200, 403],
    ["GET", "/api/projects/p1/members", undefined, 200, 200, 403],
    ["POST", "/api/categories", { name: "N", projectId: "p1" }, 200, 200, 403],
    ["POST", "/api/albums", newAlbum({}), 200, 200, 403],
    // The invited user doesn't exist, which only the owner gets to know
    [
      "POST",
      "/api/projects/p1/members",
      { email: "nobody@example.com" },
      404,
      403,
      403,
    ],
    ["DELETE", "/api/projects/p1/members/nobody", undefined, 404, 403, 403],
    ["POST", "/api/admin/jobs/j1/retry", undefined, 200, 200, 403],
  ])(
    "%s %s follows the role",
    async (method, path, body, asOwner, asMember, asOutsider) => {
      const statuses = []
      for (const user of [owner, member, outsider]) {
        // oxlint-disable-next-line no-await-in-loop -- the calls write the same rows
        const response = await as(user, method, path, body)
        statuses.push(response.status)
      }
      expect(statuses).toEqual([asOwner, asMember, asOutsider])
    },
  )

  it("rejects an album with a category of another project", async () => {
    const response = await as(
      owner,
      "POST",
      "/api/albums",
      newAlbum({ id: "a-mixed", categoryId: "c2" }),
    )
    expect(response.status).toBe(400)
  })

  it("rejects an album ID that another project uses", async () => {
    const response = await as(
      owner,
      "POST",
      "/api/albums",
      newAlbum({ id: "a2" }),
    )
    expect(response.status).toBe(403)
  })

  it.each([owner, member])("%s uploads media to the album", async (user) => {
    const id = crypto.randomUUID()
    const uploaded = await upload(user, "a1", id)
    expect(uploaded.status).toBe(200)
    const { originalPath } = uploadSchema.parse(await uploaded.json())

    const media = { ...newMedia(id, "a1"), originalPath }
    const created = await as(user, "POST", "/api/media", media)
    expect(created.status).toBe(200)

    // The files of existing media can't be replaced
    expect((await upload(user, "a1", id)).status).toBe(409)
  })

  it("stores nothing for an outsider", async () => {
    const id = crypto.randomUUID()
    expect((await upload(outsider, "a1", id)).status).toBe(403)
    expect(await storedFiles(id)).toEqual([])

    const response = await as(
      outsider,
      "POST",
      "/api/media",
      newMedia(id, "a1"),
    )
    expect(response.status).toBe(403)
  })

  it("rejects an upload without an album or with an unsafe ID", async () => {
    expect((await upload(owner, "", crypto.randomUUID())).status).toBe(400)
    expect((await upload(owner, "a1", "../../escaped")).status).toBe(400)
  })

  it("rejects media that points to the files of other media", async () => {
    const response = await as(owner, "POST", "/api/media", {
      ...newMedia(crypto.randomUUID(), "a1"),
      originalPath: `photos/${media2}-original.jpg`,
    })
    expect(response.status).toBe(400)
  })

  it("makes the creator of a project its owner, who can invite", async () => {
    const created = await as(outsider, "POST", "/api/projects", { name: "New" })
    const { id } = idSchema.parse(await created.json())

    const invite = { email: `${member}@example.com` }
    const path = `/api/projects/${id}/members`
    expect((await as(outsider, "POST", path, invite)).status).toBe(200)

    const members = await as(member, "GET", path)
    expect(await members.json()).toMatchObject([
      { userId: outsider, role: "owner" },
      { userId: member, role: "member" },
    ])
  })
})
