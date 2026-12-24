import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { createCategory } from "~~/server/utils/categories"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkProjectMember } from "~~/server/utils/projectAccess"
import { CategoryFormSchema } from "~~/shared/types/categories"

export default defineMcpTool({
  name: "create_category",
  description:
    "Create a category in a project. Look in list_categories first, names don't have to be unique.",
  inputSchema: CategoryFormSchema.extend({ projectId: z.string() }),
  annotations: { destructiveHint: false, openWorldHint: false },
  handler: async (values, event) => {
    await checkProjectMember(mcpUserId(event), values.projectId)
    return { category: await createCategory(values) }
  },
})
