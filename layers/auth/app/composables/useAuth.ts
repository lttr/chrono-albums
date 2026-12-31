import { createAuthClient } from "better-auth/vue"
import { getLoginRedirect } from "~~/layers/auth/app/utils/redirect"
import { MOCK_USER } from "~~/shared/constants/mockAuth"

let authClient: ReturnType<typeof createAuthClient> | null = null

function getAuthClient() {
  if (!authClient) {
    authClient = createAuthClient({
      baseURL: useRuntimeConfig().public.authUrl || undefined,
    })
  }
  return authClient
}

// Middleware, layout and page each call useAuth, so one server render asks for
// the session several times. Reuse the first answer, also when it is null.
const serverCache = import.meta.server
  ? {
      getCachedData: (key: string, nuxtApp: ReturnType<typeof useNuxtApp>) =>
        nuxtApp.payload.data[key],
    }
  : {}

export async function useAuth() {
  const config = useRuntimeConfig()

  // Mock auth mode - bypass better-auth entirely
  if (config.public.mockAuth) {
    const mockUser = ref(MOCK_USER)
    const mockSession = ref({ user: MOCK_USER })

    return {
      session: mockSession,
      user: computed(() => mockUser.value),
      isLoggedIn: computed(() => true),
      signInWithGoogle: async () => {
        const route = useRoute()
        await navigateTo(getLoginRedirect(route.query))
      },
      signOut: async () => {
        await navigateTo("/login")
      },
    }
  }

  // Real auth mode
  const client = getAuthClient()
  // During SSR, useFetch passes the session cookie on only to relative URLs,
  // and the auth client asks for an absolute one
  const { data: session } = await client.useSession((_url, options) =>
    useFetch("/api/auth/get-session", { ...options, ...serverCache }),
  )

  const isLoggedIn = computed(() => !!session.value?.user)
  const user = computed(() => session.value?.user ?? null)

  async function signInWithGoogle() {
    const route = useRoute()

    await client.signIn.social({
      provider: "google",
      callbackURL: getLoginRedirect(route.query),
      errorCallbackURL: "/login",
    })
  }

  async function signOut() {
    await client.signOut()
    // Force full page reload to clear client-side session state
    await navigateTo("/login", { external: true })
  }

  return {
    session,
    user,
    isLoggedIn,
    signInWithGoogle,
    signOut,
  }
}
