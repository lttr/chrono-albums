import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { listCategories } from "~~/server/utils/categories"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkProjectMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "list_categories",
  description:
    "List categories, which group the albums of a project. Not every project has them.",
  inputSchema: z.object({
    projectId: z.string().optional().describe("Only this project"),
  }),
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ projectId }, event) => {
    const userId = mcpUserId(event)
    if (projectId) {
      await checkProjectMember(userId, projectId)
    }
    return { categories: await listCategories(userId, { projectId }) }
  },
})
