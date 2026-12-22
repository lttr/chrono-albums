import type { LocationQuery } from "vue-router"

/** Where to go after login: the `redirect` query, or the admin home. */
export function getLoginRedirect(query: LocationQuery): string {
  const { redirect } = query
  return typeof redirect === "string" && redirect && redirect !== "/"
    ? redirect
    : "/admin"
}
