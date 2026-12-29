import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { updateCategory } from "~~/server/utils/categories"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkCategoryMember } from "~~/server/utils/projectAccess"
import { CategoryFormSchema } from "~~/shared/types/categories"

export default defineMcpTool({
  name: "update_category",
  description: "Change a category's name. The public link stays the same.",
  inputSchema: CategoryFormSchema.extend({ categoryId: z.string() }),
  annotations: { idempotentHint: true, openWorldHint: false },
  handler: async ({ categoryId, ...changes }, event) => {
    await checkCategoryMember(mcpUserId(event), categoryId)
    return { category: await updateCategory(categoryId, changes) }
  },
})
