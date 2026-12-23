import { createError, useRuntimeConfig } from "nuxt/server"
import { auth } from "~~/layers/auth/server/utils/auth"
import { MOCK_USER } from "~~/shared/constants/mockAuth"

export { MOCK_USER }

export const MOCK_SESSION = {
  user: MOCK_USER,
  session: {
    id: "mock-session-001",
    token: "mock-token",
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
    userId: MOCK_USER.id,
  },
}

interface EventWithHeaders {
  req: Pick<Request, "headers">
}

export function isMockAuthEnabled() {
  return useRuntimeConfig().public.mockAuth
}

/**
 * Get the current auth session, using mock session when NUXT_PUBLIC_MOCK_AUTH=true
 */
export async function getAuthSession(event: EventWithHeaders) {
  if (isMockAuthEnabled()) {
    return MOCK_SESSION
  }
  return auth.api.getSession({ headers: event.req.headers })
}

/** Get the current auth session, or respond with 401 when there is none. */
export async function requireAuthSession(event: EventWithHeaders) {
  const session = await getAuthSession(event)
  if (!session?.user) {
    throw createError({ status: 401, message: "Unauthorized" })
  }
  return session
}
