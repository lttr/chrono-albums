import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkProjectOwner } from "~~/server/utils/projectAccess"
import { updateProject } from "~~/server/utils/projects"
import { ProjectFormSchema } from "~~/shared/types/projects"

export default defineMcpTool({
  name: "update_project",
  description:
    "Change a project's name. Only the project owner can do this. The public link stays the same.",
  inputSchema: ProjectFormSchema.extend({ projectId: z.string() }),
  annotations: { idempotentHint: true, openWorldHint: false },
  handler: async ({ projectId, ...changes }, event) => {
    await checkProjectOwner(mcpUserId(event), projectId)
    return { project: await updateProject(projectId, changes) }
  },
})
