import { createHmac } from "node:crypto"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createClient } from "@libsql/client"
import { fetch, setup } from "@nuxt/test-utils/e2e"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const secret = "e2e-only-secret-0123456789abcdef"
const token = "e2e-session-token"
const signature = createHmac("sha256", secret).update(token).digest("base64")
const cookie = `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`

// The database and uploads of the tests, so they never touch .data
const dataDir = await mkdtemp(join(tmpdir(), "chrono-albums-e2e-"))
// Not inline: the type of `nuxtConfig` in setup() lacks module options
const nuxtConfig = { sourcemap: false, hub: { dir: dataDir } }

function send(path: string, init: RequestInit = {}) {
  return fetch(path, { method: "POST", redirect: "manual", ...init })
}

function sendJson(path: string, body: unknown, headers = {}) {
  return send(path, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
  })
}

function uploadForm(id: string) {
  const form = new FormData()
  form.set("id", id)
  form.set("file", new File(["not an image"], "a.jpg", { type: "image/jpeg" }))
  return form
}

async function storedFiles(id: string) {
  const files = await readdir(dataDir, { recursive: true })
  return files.filter((file) => file.includes(id))
}

describe("login on write and admin routes", async () => {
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
      "insert into auth_user (id, name, email) values ('user-1', 'Test', 'test@example.com')",
      {
        sql: "insert into auth_session (id, token, user_id, expires_at) values ('session-1', ?, 'user-1', ?)",
        args: [token, Date.now() + 3_600_000],
      },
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
})
