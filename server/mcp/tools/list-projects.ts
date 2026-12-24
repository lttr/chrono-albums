import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { listProjects } from "~~/server/utils/projects"

export default defineMcpTool({
  name: "list_projects",
  description:
    "List the projects you can access. Projects contain categories and albums.",
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async (event) => ({
    projects: await listProjects(mcpUserId(event)),
  }),
})
