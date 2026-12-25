import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { getRequestURL } from "nuxt/server"
import { z } from "zod"
import { getAlbumWithMedia } from "~~/server/utils/albums"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkAlbumMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "get_upload_page",
  description:
    "Get a link to the web page where the user adds photos and videos to an album themselves. For clients without a shell; the user has to be signed in.",
  inputSchema: z.object({ albumId: z.string() }),
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ albumId }, event) => {
    await checkAlbumMember(mcpUserId(event), albumId)
    const { album } = await getAlbumWithMedia(albumId)
    const { origin } = getRequestURL(event, { xForwardedProto: true })
    return {
      url: `${origin}/admin/projects/${album.projectId}/albums/${albumId}/upload`,
    }
  },
})
