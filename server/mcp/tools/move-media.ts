import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { getMediaOfAlbum, moveMedia } from "~~/server/utils/albumMedia"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkAlbumMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "move_media",
  description:
    "Move photos and videos from one album to another. Either all of them move or none.",
  inputSchema: z.object({
    albumId: z.string().describe("The album they are in now"),
    targetAlbumId: z.string(),
    mediaIds: z.array(z.string()).min(1).max(500),
  }),
  annotations: { destructiveHint: false, openWorldHint: false },
  handler: async ({ albumId, targetAlbumId, mediaIds }, event) => {
    const userId = mcpUserId(event)
    await checkAlbumMember(userId, albumId)
    await checkAlbumMember(userId, targetAlbumId)
    const ids = [...new Set(mediaIds)]
    await getMediaOfAlbum(albumId, ids)
    await moveMedia(ids, targetAlbumId)
    return { moved: ids.length }
  },
})
