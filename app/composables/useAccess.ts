import { useAuth } from "~~/layers/auth/app/composables/useAuth"

export type ProjectRole = "owner" | "member"

export interface ProjectMembership {
  projectId: string
  role: ProjectRole
}

interface AccessState {
  memberships: ProjectMembership[]
  loading: boolean
}

export async function useAccess() {
  // The Nuxt context is lost after the first await, so these come before it
  const nuxtApp = useNuxtApp()
  const requestFetch = useRequestFetch()
  const state = useState<AccessState>("access", () => ({
    memberships: [],
    loading: false,
  }))

  const { user, isLoggedIn } = await useAuth()

  // Fetch memberships when user logs in
  async function fetchMemberships() {
    if (!isLoggedIn.value) {
      state.value.memberships = []
      return
    }

    state.value.loading = true
    try {
      const data = await requestFetch("/api/user/memberships")
      state.value.memberships = data
    } catch {
      state.value.memberships = []
    } finally {
      state.value.loading = false
    }
  }

  // Watch for login state changes
  watch(isLoggedIn, () => void fetchMemberships())

  // On hydration the state already comes from the server
  if (!nuxtApp.isHydrating) {
    await fetchMemberships()
  }

  function getProjectRole(projectId: string): ProjectRole | null {
    const membership = state.value.memberships.find(
      (m) => m.projectId === projectId,
    )
    return membership?.role ?? null
  }

  function hasProjectAccess(projectId: string): boolean {
    return getProjectRole(projectId) !== null
  }

  function isProjectOwner(projectId: string): boolean {
    return getProjectRole(projectId) === "owner"
  }

  return {
    user,
    isLoggedIn,
    memberships: computed(() => state.value.memberships),
    loading: computed(() => state.value.loading),
    getProjectRole,
    hasProjectAccess,
    isProjectOwner,
    refetchMemberships: fetchMemberships,
  }
}
