import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { getMediaOfAlbum } from "~~/server/utils/albumMedia"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { deleteMedia } from "~~/server/utils/media"
import { checkAlbumMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "delete_media",
  description:
    "Delete photos and videos from an album for good, with their original files. It can't be undone, so name them to the user and get their consent first.",
  inputSchema: z.object({
    albumId: z.string(),
    mediaIds: z.array(z.string()).min(1).max(100),
  }),
  annotations: { destructiveHint: true, openWorldHint: false },
  handler: async ({ albumId, mediaIds }, event) => {
    await checkAlbumMember(mcpUserId(event), albumId)
    const ids = [...new Set(mediaIds)]
    const media = await getMediaOfAlbum(albumId, ids)
    await deleteMedia(ids)
    return {
      deleted: media.map(({ id, originalName }) => ({ id, originalName })),
    }
  },
})
