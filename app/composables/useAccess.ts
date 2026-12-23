export type ProjectRole = "owner" | "member"

export interface ProjectMembership {
  projectId: string
  role: ProjectRole
}

export async function useAccess() {
  const { data: memberships } = await useFetch<ProjectMembership[]>(
    "/api/user/memberships",
    { default: () => [] },
  )

  function getProjectRole(projectId: string): ProjectRole | null {
    const membership = memberships.value.find((m) => m.projectId === projectId)
    return membership?.role ?? null
  }

  function hasProjectAccess(projectId: string): boolean {
    return getProjectRole(projectId) !== null
  }

  function isProjectOwner(projectId: string): boolean {
    return getProjectRole(projectId) === "owner"
  }

  return {
    memberships,
    getProjectRole,
    hasProjectAccess,
    isProjectOwner,
  }
}
