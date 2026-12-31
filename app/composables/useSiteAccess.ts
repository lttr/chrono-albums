/** What the user can do outside of projects. Only decides what the UI shows. */
export function useSiteAccess() {
  const { data } = useFetch("/api/user/site-access")
  return {
    canCreateProjects: computed(() => data.value?.canCreateProjects ?? false),
    // Not just the opposite: neither is true until the answer comes
    cannotCreateProjects: computed(
      () => data.value?.canCreateProjects === false,
    ),
  }
}
