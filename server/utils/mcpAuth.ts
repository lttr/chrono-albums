import { createHash, timingSafeEqual } from "node:crypto"
import { createError, useRuntimeConfig } from "nuxt/server"
import type { McpEvent } from "@nuxtjs/mcp-toolkit/server"
import { eq } from "drizzle-orm"
import { db, schema } from "hub:db"
import { isMockAuthEnabled, MOCK_USER } from "~~/server/utils/mockAuth"

/** Claims of the configured user for the right token, `false` for any other. */
export async function validateMcpToken(token: string) {
  const { mcp } = useRuntimeConfig()
  if (!mcp.token || !isSameSecret(token, mcp.token)) {
    return false
  }
  if (isMockAuthEnabled()) {
    return { sub: MOCK_USER.id }
  }

  const user = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    // Better Auth stores emails in lower case
    .where(eq(schema.user.email, mcp.userEmail.toLowerCase()))
    .get()
  if (!user) {
    console.error("[mcp] No user has the email in NUXT_MCP_USER_EMAIL")
    return false
  }
  return { sub: user.id }
}

/** The user an MCP request acts as. */
export function mcpUserId(event: McpEvent) {
  const userId = event.context.oauth?.sub
  if (!userId) {
    throw createError({ status: 401, message: "Unauthorized" })
  }
  return userId
}

function isSameSecret(a: string, b: string) {
  // Hashes have the equal length that timingSafeEqual needs
  const [hashA, hashB] = [a, b].map((value) =>
    createHash("sha256").update(value).digest(),
  )
  return timingSafeEqual(hashA!, hashB!)
}
