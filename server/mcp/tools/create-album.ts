import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { createAlbum, getAlbumWithMedia } from "~~/server/utils/albums"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkProjectMember } from "~~/server/utils/projectAccess"
import { AlbumSearchParamsSchema } from "~~/shared/types/albums"

export default defineMcpTool({
  name: "create_album",
  description:
    "Create an empty album in a project, optionally in one of the project's categories. Month and year say when the event took place.",
  inputSchema: AlbumSearchParamsSchema.omit({ id: true }),
  annotations: { destructiveHint: false, openWorldHint: false },
  handler: async (values, event) => {
    await checkProjectMember(mcpUserId(event), values.projectId)
    const id = crypto.randomUUID()
    await createAlbum({ ...values, id })
    const { album } = await getAlbumWithMedia(id)
    return { album }
  },
})
