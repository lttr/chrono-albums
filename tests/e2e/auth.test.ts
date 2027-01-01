import { execFile } from "node:child_process"
import { createHash, createHmac } from "node:crypto"
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout } from "node:timers/promises"
import { promisify } from "node:util"
import { createClient } from "@libsql/client"
import { fetch, setup } from "@nuxt/test-utils/e2e"
import ffmpegPath from "ffmpeg-static"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"

const idSchema = z.object({ id: z.string() })
const uploadSchema = z.object({ originalPath: z.string() })

const albumResultSchema = z.object({ album: idSchema })
const categoryResultSchema = z.object({ category: idSchema })

const uploadUrlSchema = z.object({ url: z.string() })
const photoSchema = z.looseObject({ id: z.string(), status: z.string() })

const toolResultSchema = z.object({
  result: z.object({
    isError: z.boolean().optional(),
    content: z.array(z.object({ text: z.string() })),
    structuredContent: z.unknown().optional(),
  }),
})

const secret = "e2e-only-secret-0123456789abcdef"
// User IDs, also used as their session tokens
const owner = "user-owner"
const member = "user-member"
const outsider = "user-outsider"
const cookie = cookieOf(owner)
const mcpToken = "e2e-only-mcp-token"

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

function mcp(method: string, params: object, headers: Record<string, string>) {
  return fetch("/mcp", {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-protocol-version": "2025-06-18",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  })
}

/** Call an MCP tool as the configured user, who is the member of p1. */
async function callTool(name: string, args: object = {}) {
  const response = await mcp(
    "tools/call",
    { name, arguments: args },
    { authorization: `Bearer ${mcpToken}` },
  )
  expect(response.status).toBe(200)
  return toolResultSchema.parse(await response.json()).result
}

async function uploadUrl(albumId: string) {
  const result = await callTool("create_upload_url", { albumId })
  const { url } = uploadUrlSchema.parse(result.structuredContent)
  return new URL(url).pathname
}

function put(path: string, file: Buffer) {
  return fetch(path, { method: "PUT", body: new Uint8Array(file) })
}

/** Send a HEIC as the upload page does. */
function sendHeic(file: Buffer) {
  const body = new FormData()
  body.append(
    "file",
    new File([new Uint8Array(file)], "a.heic", { type: "image/heic" }),
  )
  body.append("id", crypto.randomUUID())
  return send("/api/upload?albumId=a1", { body, headers: { cookie } })
}

/** Photo with a date, a position and an orientation that turns it by 90°. */
function takenPhoto(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "red" } })
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD2: { DateTimeOriginal: "2024:07:01 12:30:00" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "50/1 30/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "14/1 15/1 0/1",
      },
    })
    .jpeg()
    .toBuffer()
}

/** Token of an upload URL, as the server makes it. */
function uploadToken(userId: string, albumId: string, expiresAt: number) {
  const payload = Buffer.from(
    JSON.stringify({ albumId, userId, expiresAt }),
  ).toString("base64url")
  const signature = createHmac("sha256", secret)
    .update(`photo-upload:${payload}`)
    .digest("base64url")
  return `${payload}.${signature}`
}

function sha256(file: Buffer) {
  return createHash("sha256").update(file).digest("hex")
}

/** Waits when the server is just writing. */
function openDatabase() {
  return createClient({
    url: `file:${dataDir}/db/sqlite.db`,
    timeout: 5000,
  })
}

async function query(sql: string, args: string[] = []) {
  const client = openDatabase()
  const { rows } = await client.execute({ sql, args })
  client.close()
  return rows.map((row) => Object.fromEntries(Object.entries(row)))
}

/** New album with photos of the given widths, named `<width>.jpg`. */
async function albumWithPhotos(widths: number[], projectId = "p1") {
  const result = await callTool("create_album", {
    title: "Metadata",
    month: 5,
    year: 2024,
    projectId,
  })
  const albumId = albumResultSchema.parse(result.structuredContent).album.id
  const url = await uploadUrl(albumId)
  const photos = await Promise.all(
    widths.map(async (width) => {
      const file = await takenPhoto(width, 40)
      const sent = await put(`${url}/${width}.jpg`, file)
      const { id } = photoSchema.parse(await sent.json())
      return { id, sha256: sha256(file) }
    }),
  )
  return { albumId, photos, metadataUrl: url.replace("uploads", "metadata") }
}

const infoOf = (albumId: string) =>
  query(
    `select m.originalName, i.description, i.place, i.dateTaken, i.datePrecision, i.tags, i.searchText,
      (select group_concat(p.name, ',' order by mp.position) from media_person mp
        join person p on p.id = mp.personId where mp.mediaId = m.id) as people
    from media m join media_info i on i.mediaId = m.id where m.albumId = ? order by m.originalName`,
    [albumId],
  )

async function slugOf(table: "project" | "album", id: string) {
  const rows = await query(`select slug from ${table} where id = ?`, [id])
  return z.object({ slug: z.string() }).parse(rows[0]).slug
}

/** File names that the public search finds. */
async function find(filters: Record<string, string>) {
  const response = await fetch(`/api/search?${new URLSearchParams(filters)}`)
  expect(response.status).toBe(200)
  const { total, media } = z
    .object({
      total: z.number(),
      media: z.array(z.object({ originalName: z.string() })),
    })
    .parse(await response.json())
  expect(total).toBe(media.length)
  return media.map(({ originalName }) => originalName)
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

/** Any path under /sign-in has the login limit, 3 requests in 10 seconds. */
async function loginAttempt(forwardedFor: string) {
  const response = await send("/api/auth/sign-in/none", {
    headers: { "x-forwarded-for": forwardedFor },
  })
  return response.status
}

/** The member isn't the site owner, so the API doesn't let them create one. */
async function projectOwnedByMember(name: string) {
  const id = crypto.randomUUID()
  await query("insert into project (id, name, slug) values (?, ?, ?)", [
    id,
    name,
    id,
  ])
  await query(
    "insert into project_membership (project_id, user_id, role) values (?, ?, 'owner')",
    [id, member],
  )
  return id
}

async function pageOf(user: string, path: string) {
  const response = await as(user, "GET", path)
  return response.text()
}

let signIns = 0

/** Sign in through the Google stub, which takes the email as the code. */
async function signIn(email: string) {
  signIns += 1
  const started = await sendJson(
    "/api/auth/sign-in/social",
    { provider: "google", callbackURL: "/admin", errorCallbackURL: "/login" },
    {
      origin: "http://localhost:3000",
      // An address of its own, because of the login limit
      "x-forwarded-for": `192.0.2.${signIns}, 104.16.0.1`,
    },
  )
  expect(started.status).toBe(200)
  const { url } = z.object({ url: z.string() }).parse(await started.json())
  expect(new URL(url).searchParams.get("prompt")).toBe("select_account")
  const state = new URL(url).searchParams.get("state") ?? ""
  const response = await fetch(
    `/api/auth/callback/google?${new URLSearchParams({ code: email, state })}`,
    { redirect: "manual", headers: { cookie: cookiesOf(started).join("; ") } },
  )
  return {
    location: response.headers.get("location"),
    session: cookiesOf(response).find((item) =>
      /^better-auth\.session_token=./.test(item),
    ),
  }
}

function cookiesOf(response: Response) {
  return response.headers.getSetCookie().map((item) => item.split(";")[0]!)
}

describe("API access", async () => {
  await setup({
    nuxtConfig,
    env: {
      // better-auth limits requests only in production
      NODE_ENV: "production",
      NUXT_AUTH_SECRET: secret,
      // Set as in production; an http URL keeps the plain cookie name
      NUXT_PUBLIC_AUTH_URL: "http://localhost:3000",
      NUXT_PUBLIC_MOCK_AUTH: "false",
      NUXT_AUTH_GOOGLE_CLIENT_ID: "e2e-client",
      NUXT_AUTH_GOOGLE_CLIENT_SECRET: "e2e-client-secret",
      NODE_OPTIONS: `--import=${new URL("google-stub.ts", import.meta.url).href}`,
      NUXT_OWNER_EMAIL: `${owner}@Example.com`,
      NUXT_MCP_TOKEN: mcpToken,
      NUXT_MCP_USER_EMAIL: `${member}@Example.com`,
    },
  })

  beforeAll(async () => {
    const client = openDatabase()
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

    // NuxtHub keeps the database path in node_modules, so a typecheck or dev
    // server started during the build can point the server to .data
    const response = await as(owner, "GET", "/api/projects")
    if (response.status !== 200) {
      throw new Error(
        `The server doesn't see the test database (status ${response.status}). Run the e2e tests again without a typecheck, dev server or build next to them.`,
      )
    }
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

  it("limits login attempts per visitor behind Cloudflare", async () => {
    // Neither another Cloudflare address nor a forged one gives a new limit
    expect(await loginAttempt("203.0.113.1, 104.16.0.1")).toBe(404)
    expect(await loginAttempt("203.0.113.1, 172.64.0.1")).toBe(404)
    expect(await loginAttempt("198.51.100.1, 203.0.113.1, 104.16.0.2")).toBe(
      404,
    )
    expect(await loginAttempt("198.51.100.2, 203.0.113.1, 104.16.0.3")).toBe(
      429,
    )

    expect(await loginAttempt("203.0.113.2, 104.16.0.1")).toBe(404)
  })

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
    ["PATCH", "/api/projects/p1"],
    ["PATCH", "/api/categories/c1"],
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
    const client = openDatabase()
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
    ["PATCH", "/api/projects/p1", { name: "P1" }, 200, 403, 403],
    ["PATCH", "/api/categories/c1", { name: "C1" }, 200, 200, 403],
    ["PATCH", "/api/categories/none", { name: "N" }, 404, 404, 404],
    ["GET", "/api/projects/p1/members", undefined, 200, 200, 403],
    ["POST", "/api/categories", { name: "N", projectId: "p1" }, 200, 200, 403],
    ["POST", "/api/albums", newAlbum({}), 200, 200, 403],
    [
      "POST",
      "/api/projects/p1/members",
      { email: "nobody@example.com" },
      200,
      403,
      403,
    ],
    ["GET", "/api/projects/p1/invitations", undefined, 200, 200, 403],
    [
      "DELETE",
      "/api/projects/p1/invitations/nobody%40example.com",
      undefined,
      200,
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

  it.each([
    ["project", "/api/projects"],
    ["category", "/api/categories"],
  ])("renames a %s and keeps its public address", async (_, path) => {
    // The project ID is ignored for a project
    const values = { name: "Old", projectId: "p1" }
    const created = await as(owner, "POST", path, values)
    const { id } = idSchema.parse(await created.json())
    const list = await as(owner, "GET", path)
    const before = z
      .array(z.looseObject({ id: z.string() }))
      .parse(await list.json())
      .find((item) => item.id === id)

    const blank = await as(owner, "PATCH", `${path}/${id}`, { name: " " })
    expect(blank.status).toBe(400)

    const renamed = await as(owner, "PATCH", `${path}/${id}`, { name: " New " })
    expect(await renamed.json()).toEqual({ ...before, name: "New" })
  })

  it("rejects an album with a category of another project", async () => {
    const response = await as(
      owner,
      "POST",
      "/api/albums",
      newAlbum({ id: "a-mixed", categoryId: "c2" }),
    )
    expect(response.status).toBe(400)
  })

  it.each([
    ["a category of another project", { categoryId: "c2" }],
    ["an invalid month", { month: 13 }],
    ["no changes", {}],
  ])("rejects an album update with %s", async (_, changes) => {
    const response = await as(owner, "PATCH", "/api/albums/a1", changes)
    expect(response.status).toBe(400)
  })

  it("updates only the given values of an album", async () => {
    const created = await as(
      owner,
      "POST",
      "/api/albums",
      newAlbum({ id: "a-patch", categoryId: "c1" }),
    )
    expect(created.status).toBe(200)

    const path = "/api/albums/a-patch"
    const changes = { title: "Changed", year: 2021, categoryId: null }
    expect((await as(owner, "PATCH", path, changes)).status).toBe(200)

    const album = await as(owner, "GET", path)
    expect(await album.json()).toMatchObject({
      album: { ...changes, month: 1, sortOrder: "date", projectId: "p1" },
    })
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

  it("lets only the site owner create projects", async () => {
    for (const user of [member, outsider]) {
      // oxlint-disable-next-line no-await-in-loop -- one request at a time is enough
      const response = await as(user, "POST", "/api/projects", { name: "No" })
      expect(response.status).toBe(403)
    }
  })

  it("waits with a write while another program has the database locked", async () => {
    const client = openDatabase()
    const other = await client.transaction("write")
    await other.execute("update project set name = name where id = 'p1'")
    const waiting = as(owner, "POST", "/api/categories", {
      name: "Waited",
      projectId: "p1",
    })
    await setTimeout(300)
    await other.commit()
    client.close()

    expect((await waiting).status).toBe(200)
    expect(
      await query("select name from category where name = 'Waited'"),
    ).toHaveLength(1)
  })

  it("offers a new project only to the site owner", async () => {
    const link = 'href="/admin/projects/new"'
    const form = 'class="project-form"'

    expect(await pageOf(owner, "/admin/projects")).toContain(link)
    expect(await pageOf(owner, "/admin/projects/new")).toContain(form)
    expect(await pageOf(member, "/admin/projects")).not.toContain(link)
    const page = await pageOf(member, "/admin/projects/new")
    expect(page).not.toContain(form)
    expect(page).toContain("jen vlastník webu")
  })

  it("refuses the sign-in of a stranger and stores nothing", async () => {
    const { location, session } = await signIn("stranger@example.com")
    expect(location).toContain("/login?error=not_invited")
    expect(session).toBeUndefined()
    expect(
      await query("select id from auth_user where email = ?", [
        "stranger@example.com",
      ]),
    ).toEqual([])
  })

  it("refuses an invited email that Google hasn't verified", async () => {
    const path = "/api/projects/p1/members"
    const email = "unverified@example.com"
    expect((await as(owner, "POST", path, { email })).status).toBe(200)
    expect((await signIn(email)).location).toContain("error=not_invited")
  })

  it("lets an invited person in, only until they are removed", async () => {
    const path = "/api/projects/p1/members"
    const invite = { email: "Guest@Example.com" }
    expect((await as(owner, "POST", path, invite)).status).toBe(200)
    expect((await as(owner, "POST", path, invite)).status).toBe(409)

    const { location, session } = await signIn("guest@example.com")
    expect(location).toMatch(/\/admin$/)
    const asGuest = () =>
      fetch("/api/user/memberships", { headers: { cookie: session! } })
    expect(await (await asGuest()).json()).toEqual([
      { projectId: "p1", role: "member" },
    ])
    expect(
      await query("select email from project_invitation where email = ?", [
        "guest@example.com",
      ]),
    ).toEqual([])

    const [guest] = await query("select id from auth_user where email = ?", [
      "guest@example.com",
    ])
    const { id } = idSchema.parse(guest)
    expect((await as(owner, "DELETE", `${path}/${id}`)).status).toBe(200)
    expect((await asGuest()).status).toBe(401)
    expect((await signIn("guest@example.com")).location).toContain(
      "error=not_invited",
    )
  })

  it("lets the site owner in without an invitation", async () => {
    // The user exists only in the database so far, not linked to Google
    await query("update auth_user set email_verified = 1 where id = ?", [owner])
    const { location, session } = await signIn(`${owner}@example.com`)
    expect(location).toMatch(/\/admin$/)
    expect(session).toBeDefined()
  })

  it("makes the creator of a project its owner, who can invite", async () => {
    const created = await as(owner, "POST", "/api/projects", { name: "New" })
    const { id } = idSchema.parse(await created.json())

    const invite = { email: `${member}@example.com` }
    const path = `/api/projects/${id}/members`
    expect((await as(owner, "POST", path, invite)).status).toBe(200)

    const members = await as(member, "GET", path)
    expect(await members.json()).toMatchObject([
      { userId: owner, role: "owner" },
      { userId: member, role: "member" },
    ])
  })

  it.each<[string, Record<string, string>]>([
    ["no token", {}],
    ["a wrong token", { authorization: "Bearer wrong" }],
    ["an empty token", { authorization: "Bearer " }],
    ["a session only", { cookie }],
  ])("MCP returns 401 for %s", async (_, headers) => {
    const response = await mcp("tools/list", {}, headers)
    expect(response.status).toBe(401)
  })

  it("MCP lists only the data of the user's projects", async () => {
    const { structuredContent: projects } = await callTool("list_projects")
    expect(projects).toMatchObject({
      projects: expect.arrayContaining([expect.objectContaining({ id: "p1" })]),
    })
    expect(JSON.stringify(projects)).not.toContain('"p2"')

    const { structuredContent: categories } = await callTool("list_categories")
    expect(JSON.stringify(categories)).toContain('"c1"')
    expect(JSON.stringify(categories)).not.toContain('"c2"')

    const { structuredContent: albums } = await callTool("list_albums")
    expect(JSON.stringify(albums)).toContain('"a1"')
    expect(JSON.stringify(albums)).not.toContain('"a2"')
  })

  it("MCP filters albums", async () => {
    const inCategory = await callTool("list_albums", { categoryId: "c1" })
    expect(inCategory.structuredContent).toMatchObject({
      albums: [{ id: "a1" }],
    })
    const inYear = await callTool("list_albums", { year: 1999 })
    expect(inYear.structuredContent).toEqual({ albums: [] })
  })

  it("MCP returns an album, with its media on request", async () => {
    const summary = await callTool("get_album", { albumId: "a1" })
    expect(summary.structuredContent).toMatchObject({
      album: { id: "a1", categoryName: "C1", mediaCount: expect.any(Number) },
    })
    expect(summary.structuredContent).not.toHaveProperty("media")

    const full = await callTool("get_album", {
      albumId: "a1",
      includeMedia: true,
    })
    expect(full.structuredContent).toMatchObject({
      media: expect.arrayContaining([expect.objectContaining({ id: media1 })]),
    })
  })

  it("MCP creates a category and an album, and updates the album", async () => {
    const category = await callTool("create_category", {
      projectId: "p1",
      name: "Trips",
    })
    const categoryId = categoryResultSchema.parse(category.structuredContent)
      .category.id

    const values = { title: "Trip", month: 5, year: 2024, projectId: "p1" }
    const created = await callTool("create_album", { ...values, categoryId })
    expect(created.structuredContent).toMatchObject({
      album: { ...values, categoryId, categoryName: "Trips" },
    })
    const albumId = albumResultSchema.parse(created.structuredContent).album.id

    const updated = await callTool("update_album", {
      albumId,
      month: 6,
      categoryId: null,
      sortOrder: "name",
    })
    expect(updated.structuredContent).toMatchObject({
      album: { ...values, month: 6, categoryId: null, sortOrder: "name" },
    })
  })

  it("MCP updates a category", async () => {
    const created = await callTool("create_category", {
      projectId: "p1",
      name: "Old",
    })
    const { category } = z
      .object({ category: z.looseObject({ id: z.string() }) })
      .parse(created.structuredContent)

    const updated = await callTool("update_category", {
      categoryId: category.id,
      name: "New",
    })
    expect(updated.structuredContent).toEqual({
      category: { ...category, name: "New" },
    })
  })

  it("MCP updates a project the user owns", async () => {
    const id = await projectOwnedByMember("Old")

    const updated = await callTool("update_project", {
      projectId: id,
      name: "New",
    })
    expect(updated.structuredContent).toMatchObject({
      project: { id, name: "New" },
    })
  })

  const mcpAlbum = { title: "Trip", month: 5, year: 2024, projectId: "p1" }

  it.each<[string, object, string]>([
    ["create_category", { projectId: "p2", name: "No" }, "[403] Access denied"],
    ["create_album", { ...mcpAlbum, projectId: "p2" }, "[403] Access denied"],
    [
      "create_album",
      { ...mcpAlbum, categoryId: "c2" },
      "[400] Category is not in this project",
    ],
    [
      "update_project",
      { projectId: "p1", name: "No" },
      "[403] Only the project owner can do this",
    ],
    [
      "update_category",
      { categoryId: "c2", name: "No" },
      "[403] Access denied",
    ],
    [
      "update_category",
      { categoryId: "none", name: "No" },
      "[404] Category not found",
    ],
    ["update_album", { albumId: "a2", month: 2 }, "[403] Access denied"],
    [
      "update_album",
      { albumId: "a1", categoryId: "c2" },
      "[400] Category is not in this project",
    ],
    ["update_album", { albumId: "a1" }, "[400] Nothing to update"],
    ["get_album", { albumId: "a2" }, "[403] Access denied"],
    [
      "import_metadata",
      { albumId: "a2", photos: [{ fileName: "v.mp4" }] },
      "[403] Access denied",
    ],
    ["create_upload_url", { albumId: "a2" }, "[403] Access denied"],
    ["get_upload_page", { albumId: "a2" }, "[403] Access denied"],
    [
      "view_photos",
      { albumId: "a2", mediaIds: [media2] },
      "[403] Access denied",
    ],
    [
      "view_photos",
      { albumId: "a1", mediaIds: [media2] },
      `[404] Media ${media2} is not in this album`,
    ],
    [
      "delete_media",
      { albumId: "a2", mediaIds: [media2] },
      "[403] Access denied",
    ],
    [
      "delete_media",
      { albumId: "a1", mediaIds: [media1, media2] },
      `[404] Media ${media2} is not in this album`,
    ],
    [
      "move_media",
      { albumId: "a1", targetAlbumId: "a2", mediaIds: [media1] },
      "[403] Access denied",
    ],
    [
      "move_media",
      { albumId: "a2", targetAlbumId: "a1", mediaIds: [media2] },
      "[403] Access denied",
    ],
    ["get_album", { albumId: "none" }, "[404] Album not found"],
    ["list_albums", { projectId: "p2" }, "[403] Access denied"],
    ["list_categories", { projectId: "p2" }, "[403] Access denied"],
  ])("MCP %s with %o is refused", async (name, args, message) => {
    const result = await callTool(name, args)
    expect(result.isError).toBe(true)
    expect(result.content[0]?.text).toContain(message)
  })

  it("adds a photo unchanged, and only once", async () => {
    const url = await uploadUrl("a1")
    const photo = await takenPhoto(80, 40)
    const sent = await put(`${url}/D%C4%9Bti%201.jpg`, photo)
    expect(sent.status).toBe(201)
    const created = photoSchema.parse(await sent.json())
    expect(created).toMatchObject({
      status: "created",
      // Upright, as the EXIF orientation says
      width: 40,
      height: 80,
      dateTaken: "2024-07-01T10:30:00.000Z",
      hasLocation: true,
      warnings: [expect.stringContaining("only 80 px")],
    })

    const again = await put(`${url}/copy.jpg`, photo)
    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ ...created, status: "already-exists" })

    const client = openDatabase()
    const { rows } = await client.execute({
      sql: "select slug, originalName, fileName, locationLat, locationLon from media where id = ?",
      args: [created.id],
    })
    client.close()
    expect(rows).toMatchObject([
      {
        originalName: "Děti 1.jpg",
        fileName: "Děti 1.jpg",
        locationLat: 50.5,
        locationLon: -14.25,
      },
    ])

    const { slug } = z.object({ slug: z.string() }).parse(rows[0])
    const original = await fetch(`/m/${slug}/original`)
    expect(original.headers.get("content-disposition")).toBe(
      `inline; filename="D_ti 1.jpg"; filename*=UTF-8''D%C4%9Bti%201.jpg`,
    )
    expect(Buffer.from(await original.arrayBuffer()).equals(photo)).toBe(true)
  })

  it("stores two uploads of the same photo at once as one", async () => {
    const url = await uploadUrl("a1")
    const photo = await takenPhoto(60, 60)
    const responses = await Promise.all([
      put(`${url}/a.jpg`, photo),
      put(`${url}/a.jpg`, photo),
    ])
    const photos = await Promise.all(
      responses.map(async (sent) => photoSchema.parse(await sent.json())),
    )
    expect(photos[0]?.id).toBe(photos[1]?.id)
    expect(photos.map((sent) => sent.status).toSorted()).toEqual([
      "already-exists",
      "created",
    ])
  })

  it("views, moves and deletes a photo", async () => {
    const created = await callTool("create_album", mcpAlbum)
    const target = albumResultSchema.parse(created.structuredContent).album.id
    const url = await uploadUrl("a1")
    const photo = await takenPhoto(70, 50)
    const sent = await put(`${url}/move.jpg`, photo)
    const { id } = photoSchema.parse(await sent.json())

    const viewed = await mcp(
      "tools/call",
      { name: "view_photos", arguments: { albumId: "a1", mediaIds: [id] } },
      { authorization: `Bearer ${mcpToken}` },
    )
    expect(await viewed.json()).toMatchObject({
      result: {
        content: [
          { type: "text", text: `${id} move.jpg` },
          { type: "image", mimeType: "image/webp", data: expect.any(String) },
        ],
      },
    })

    const moved = await callTool("move_media", {
      albumId: "a1",
      targetAlbumId: target,
      mediaIds: [id],
    })
    expect(moved.structuredContent).toEqual({ moved: 1 })
    const again = await put(`${url}/move.jpg`, photo)
    expect(await again.json()).toMatchObject({
      status: "already-exists",
      warnings: expect.arrayContaining([expect.stringContaining(target)]),
    })

    expect(await storedFiles(id)).not.toEqual([])
    const deleted = await callTool("delete_media", {
      albumId: target,
      mediaIds: [id],
    })
    expect(deleted.structuredContent).toEqual({
      deleted: [{ id, originalName: "move.jpg" }],
    })
    expect(await storedFiles(id)).toEqual([])
  })

  it("links to the upload page", async () => {
    const { structuredContent } = await callTool("get_upload_page", {
      albumId: "a1",
    })
    const { url } = uploadUrlSchema.parse(structuredContent)
    expect(new URL(url).pathname).toBe("/admin/projects/p1/albums/a1/upload")
  })

  it("adds a video once and transcodes it", async () => {
    const path = join(dataDir, "source.mov")
    await promisify(execFile)(ffmpegPath!, [
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=160x120:rate=5:duration=1",
      "-metadata",
      "creation_time=2024-07-01T10:30:00Z",
      path,
    ])
    const video = await readFile(path)
    const url = await uploadUrl("a1")
    const sent = await put(`${url}/clip.mov`, video)
    expect(sent.status).toBe(201)
    const created = photoSchema.parse(await sent.json())
    expect(created).toMatchObject({
      status: "created",
      width: 160,
      height: 120,
      dateTaken: "2024-07-01T10:30:00.000Z",
      warnings: [],
    })

    const again = await put(`${url}/clip.mov`, video)
    expect(await again.json()).toEqual({ ...created, status: "already-exists" })

    await expect
      .poll(() => storedFiles(`${created.id}.mp4`), { timeout: 15_000 })
      .not.toEqual([])
  }, 20_000)

  it("refuses a damaged video", async () => {
    const file = Buffer.from("\0\0\0\x18ftypmp42 and no more")
    const response = await put(`${await uploadUrl("a1")}/a.mp4`, file)
    expect(response.status).toBe(415)
    expect(await response.json()).toMatchObject({
      message: expect.stringContaining("damaged"),
    })
  })

  it("refuses a photo over the size limit in pixels", async () => {
    const url = await uploadUrl("a1")
    const sent = await put(`${url}/big.jpg`, await takenPhoto(4100, 50))
    expect(sent.status).toBe(422)
    expect(await sent.json()).toMatchObject({
      message: expect.stringContaining("4032 px at most"),
      data: { accepts: { maxSide: 4032 } },
    })
  })

  it("has no warnings for a photo in full size", async () => {
    const url = await uploadUrl("a1")
    const sent = await put(`${url}/full.jpg`, await takenPhoto(4032, 50))
    expect(await sent.json()).toMatchObject({ height: 4032, warnings: [] })
  })

  it("converts a HEIC from the web page to JPEG", async () => {
    const heic = await readFile("fixtures/images/test.heic")
    const sent = await sendHeic(heic)
    expect(sent.status).toBe(200)
    expect(await sent.json()).toMatchObject({ width: 320, height: 240 })

    const damaged = await sendHeic(heic.subarray(0, 900))
    expect(damaged.status).toBe(415)
  })

  it("warns about a photo without a date", async () => {
    const url = await uploadUrl("a1")
    const plain = await sharp(await takenPhoto(30, 30))
      .jpeg()
      .toBuffer()
    const sent = await put(`${url}/plain.jpg`, plain)
    expect(await sent.json()).toMatchObject({
      dateTaken: null,
      hasLocation: false,
      warnings: expect.arrayContaining([
        expect.stringContaining("DateTimeOriginal"),
      ]),
    })
  })

  it.each<[string, Buffer, number, string]>([
    ["a HEIC", Buffer.from("\0\0\0\x18ftypheic"), 415, "HEIC"],
    ["a text", Buffer.from("not a photo"), 415, "not a JPEG"],
    ["a damaged JPEG", Buffer.from([255, 216, 255, 224, 0]), 415, "damaged"],
    ["a big file", Buffer.alloc(10 * 1024 * 1024 + 1), 413, "ifYouMustEncode"],
  ])("refuses %s and says what it accepts", async (_, file, status, text) => {
    const response = await put(`${await uploadUrl("a1")}/a.jpg`, file)
    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({
      message: expect.stringContaining(text),
      data: { accepts: { mimeTypes: ["image/jpeg"] } },
    })
  })

  it("makes an https upload URL behind the proxy", async () => {
    const response = await mcp(
      "tools/call",
      { name: "create_upload_url", arguments: { albumId: "a1" } },
      { authorization: `Bearer ${mcpToken}`, "x-forwarded-proto": "https" },
    )
    const { result } = toolResultSchema.parse(await response.json())
    const { url } = uploadUrlSchema.parse(result.structuredContent)
    expect(new URL(url).protocol).toBe("https:")
  })

  it("refuses an empty file and a changed upload URL", async () => {
    const url = await uploadUrl("a1")
    expect((await put(`${url}/a.jpg`, Buffer.alloc(0))).status).toBe(400)
    const photo = await takenPhoto(20, 20)
    expect((await put(`${url}x/a.jpg`, photo)).status).toBe(401)
  })

  it("refuses an upload URL after the user lost access", async () => {
    const url = await uploadUrl("a1")
    const membership = `project_membership where project_id = 'p1' and user_id = '${member}'`
    const client = openDatabase()
    await client.execute(`delete from ${membership}`)
    try {
      const response = await put(`${url}/a.jpg`, await takenPhoto(20, 20))
      expect(response.status).toBe(403)
    } finally {
      await client.execute(
        `insert into project_membership (project_id, user_id, role) values ('p1', '${member}', 'member')`,
      )
      client.close()
    }
  })

  it("keeps the hash and camera data that the server reads itself", async () => {
    const id = crypto.randomUUID()
    const uploaded = await upload(owner, "a1", id)
    const { originalPath } = uploadSchema.parse(await uploaded.json())
    const media = {
      ...newMedia(id, "a1"),
      originalPath,
      contentHash: "forged",
      exif: { camera: "Forged" },
    }
    expect((await as(owner, "POST", "/api/media", media)).status).toBe(200)

    const files = await readdir(dataDir, { recursive: true })
    const stored = files.find((file) => file.endsWith(`${id}-original.jpg`))
    expect(
      await query("select contentHash, exif from media where id = ?", [id]),
    ).toEqual([
      {
        contentHash: sha256(await readFile(join(dataDir, stored!))),
        exif: "{}",
      },
    ])
  })

  it("imports metadata and replaces only those of the given photos", async () => {
    const { albumId, photos, metadataUrl } = await albumWithPhotos([50, 51, 52])
    const entries = [
      {
        sha256: photos[0]!.sha256,
        description: "Žaneta na kopci.",
        people: ["Žaneta", "Ben", "Žaneta"],
        place: { name: "Lhota" },
        tags: ["zima"],
        date: "2012-07-01T12:00:00",
        datePrecision: "year",
      },
      { fileName: "51.jpg", people: ["Ben"] },
      { fileName: "none.jpg" },
    ]
    const report = {
      matchedByContent: 1,
      matchedByName: ["51.jpg"],
      unmatched: ["none.jpg"],
      conflicts: [],
      photosWithoutMetadata: ["52.jpg"],
      newPeople: ["Žaneta", "Ben"],
    }

    const trial = await sendJson(`${metadataUrl}?dryRun=true`, {
      photos: entries,
    })
    expect(await trial.json()).toEqual(report)
    expect(await infoOf(albumId)).toEqual([])
    expect(await query("select * from person where name = 'Ben'")).toEqual([])

    const imported = await sendJson(metadataUrl, { photos: entries })
    expect(await imported.json()).toEqual(report)
    const first = {
      originalName: "50.jpg",
      description: "Žaneta na kopci.",
      place: "Lhota",
      dateTaken: "2012-07-01T10:00:00.000Z",
      datePrecision: "year",
      tags: '["zima"]',
      searchText: " zaneta na kopci zaneta ben zaneta lhota zima",
      people: "Žaneta,Ben",
    }
    const before = await infoOf(albumId)
    expect(before).toMatchObject([first, { people: "Ben" }])

    const again = await sendJson(metadataUrl, { photos: entries })
    expect(await again.json()).toEqual({ ...report, newPeople: [] })
    expect(await infoOf(albumId)).toEqual(before)

    const tool = await callTool("import_metadata", {
      albumId,
      photos: [{ fileName: "51.jpg", description: "Jen text" }],
    })
    expect(tool.structuredContent).toMatchObject({ matchedByName: ["51.jpg"] })
    expect(await infoOf(albumId)).toEqual([
      before[0],
      {
        originalName: "51.jpg",
        description: "Jen text",
        place: null,
        dateTaken: null,
        datePrecision: null,
        tags: null,
        searchText: " jen text",
        people: null,
      },
    ])

    // The imported date wins over the one from the file
    const album = await callTool("get_album", { albumId, includeMedia: true })
    expect(album.structuredContent).toMatchObject({
      media: [
        { dateTaken: "2012-07-01T10:00:00.000Z", hasMetadata: true },
        { dateTaken: "2024-07-01T10:30:00.000Z" },
        { dateTaken: "2024-07-01T10:30:00.000Z" },
      ],
    })
  })

  it("refuses metadata without a valid token", async () => {
    const later = Date.now() + 60_000
    const cases: [string, number][] = [
      [uploadToken(member, "a1", later), 200],
      [`${uploadToken(member, "a1", later)}x`, 401],
      [uploadToken(member, "a1", Date.now() - 1000), 401],
      [uploadToken(outsider, "a1", later), 403],
      [uploadToken(member, "a2", later), 403],
    ]
    const statuses = await Promise.all(
      cases.map(async ([token]) => {
        const body = { photos: [{ fileName: "none.jpg" }] }
        return (await sendJson(`/api/metadata/${token}`, body)).status
      }),
    )
    expect(statuses).toEqual(cases.map(([, status]) => status))
  })

  it.each<[string, string, string, number, string]>([
    ["an unknown key", "", '{"photos":[{"fileNme":"a"}]}', 400, "fileNme"],
    ["another value of dryRun", "?dryRun=1", '{"photos":[]}', 400, "dryRun"],
    ["a text", "", "no", 400, "not JSON"],
    ["too much data", "", " ".repeat(1024 * 1024 + 1), 413, "several"],
  ])("refuses metadata with %s", async (_, search, body, status, text) => {
    const token = uploadToken(member, "a1", Date.now() + 60_000)
    const response = await send(`/api/metadata/${token}${search}`, { body })
    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({
      message: expect.stringContaining(text),
    })
  })

  it("links a moved photo to people of its new project", async () => {
    const { albumId, photos, metadataUrl } = await albumWithPhotos([53])
    const { id } = photos[0]!
    const entry = { sha256: photos[0]!.sha256, people: ["Cyril", "Dana"] }
    await sendJson(metadataUrl, { photos: [entry] })

    const projectId = await projectOwnedByMember("Other")
    await query(
      "insert into person (id, projectId, name, slug) values ('dana', ?, 'Dana', 'dana')",
      [projectId],
    )
    const target = await callTool("create_album", { ...mcpAlbum, projectId })
    const targetId = albumResultSchema.parse(target.structuredContent).album.id
    await callTool("move_media", {
      albumId,
      targetAlbumId: targetId,
      mediaIds: [id],
    })
    const links = await query(
      "select p.name, p.projectId from media_person mp join person p on p.id = mp.personId where mp.mediaId = ? order by mp.position",
      [id],
    )
    expect(links).toEqual([
      { name: "Cyril", projectId },
      { name: "Dana", projectId },
    ])

    await callTool("delete_media", { albumId: targetId, mediaIds: [id] })
    const left = await query(
      "select mediaId from media_info where mediaId = ?1 union all select mediaId from media_person where mediaId = ?1",
      [id],
    )
    expect(left).toEqual([])
  })

  it("shows a person and finds photos without a session", async () => {
    const projectId = await projectOwnedByMember("Lidé")
    const [first, second] = await Promise.all([
      albumWithPhotos([60, 61], projectId),
      albumWithPhotos([62], projectId),
    ])
    const other = await albumWithPhotos([63])
    const olga = { people: ["Olga"], description: "Žaneta s batohem 100%" }
    await Promise.all([
      sendJson(first.metadataUrl, {
        photos: [
          {
            ...olga,
            fileName: "60.jpg",
            place: { name: "Lhota" },
            // Still 2011 in UTC
            date: "2012-01-01T00:30:00",
          },
          { fileName: "61.jpg", description: "Pleso", people: ["Filip"] },
        ],
      }),
      sendJson(second.metadataUrl, {
        photos: [{ ...olga, fileName: "62.jpg", date: "2011-05-01T10:00:00" }],
      }),
      sendJson(other.metadataUrl, {
        photos: [{ ...olga, fileName: "63.jpg" }],
      }),
    ])
    const project = await slugOf("project", projectId)
    const album = await slugOf("album", first.albumId)

    const page = await fetch(`/api/projects/by-slug/${project}`)
    const { people } = z
      .object({
        people: z.array(
          z.object({ name: z.string(), slug: z.string(), count: z.number() }),
        ),
      })
      .parse(await page.json())
    expect(people).toMatchObject([
      { name: "Olga", count: 2 },
      { name: "Filip", count: 1 },
    ])

    const person = await fetch(`/api/people/by-slug/${people[0]!.slug}`)
    expect(await person.json()).toMatchObject({
      person: { name: "Olga", count: 2 },
      project: { slug: project },
      media: [{ originalName: "62.jpg" }, { originalName: "60.jpg" }],
    })
    const html = await (await fetch(`/o/${people[0]!.slug}`)).text()
    expect(html).toContain("2 fotky")
    expect(html).toContain("noindex")
    expect((await fetch("/api/people/by-slug/none")).status).toBe(404)

    expect(await find({ project, q: "zaneta BATOH" })).toEqual([
      "62.jpg",
      "60.jpg",
    ])
    expect(await find({ album, q: "zaneta batoh" })).toEqual(["60.jpg"])
    expect(await find({ project, q: "les" })).toEqual([])
    expect(await find({ project, q: "%" })).toEqual([])
    expect(await find({ project, q: "z_neta" })).toEqual([])
    expect(await find({ project, year: "2012" })).toEqual(["60.jpg"])
    const all = { q: "batoh", person: "Olga", place: "Lhota", year: "2012" }
    expect(await find({ project, ...all })).toEqual(["60.jpg"])
    expect(await find({ project, ...all, person: "Filip" })).toEqual([])

    const filters = await fetch(`/api/search/filters?album=${album}`)
    expect(await filters.json()).toEqual({
      people: ["Filip", "Olga"],
      places: ["Lhota"],
      years: [2024, 2012],
    })
  })

  it.each([
    ["no filter", "project=x", 400],
    ["no scope", "q=a", 400],
    ["two scopes", "project=x&album=x&q=a", 400],
    ["an unknown project", "project=none&q=a", 404],
    ["an unknown album", "album=none&q=a", 404],
  ])("refuses a search with %s", async (_, search, status) => {
    expect((await fetch(`/api/search?${search}`)).status).toBe(status)
  })

  it("MCP serves the instructions and the upload skill", async () => {
    const headers = { authorization: `Bearer ${mcpToken}` }
    const started = await mcp(
      "initialize",
      {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "e2e", version: "1" },
      },
      headers,
    )
    expect(await started.text()).toContain("create_upload_url")

    const uri = "skill://upload-album/SKILL.md"
    const skill = await mcp("resources/read", { uri }, headers)
    expect(await skill.text()).toContain("# Upload photos to an album")
  })

  it("MCP names the invalid value", async () => {
    const response = await mcp(
      "tools/call",
      { name: "create_album", arguments: { ...mcpAlbum, title: "No" } },
      { authorization: `Bearer ${mcpToken}` },
    )
    expect(await response.text()).toContain("3-70 znaků")
  })
})
