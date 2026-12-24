import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { listAlbums } from "~~/server/utils/albums"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkProjectMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "list_albums",
  description:
    "List albums with their project, category and media count, newest first.",
  inputSchema: z.object({
    projectId: z.string().optional().describe("Only this project"),
    categoryId: z.string().optional().describe("Only this category"),
    year: z.int().optional().describe("Only this year, e.g. 2026"),
  }),
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async (filter, event) => {
    const userId = mcpUserId(event)
    if (filter.projectId) {
      await checkProjectMember(userId, filter.projectId)
    }
    return { albums: await listAlbums(userId, filter) }
  },
})
