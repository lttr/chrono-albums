import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { getAlbumWithMedia, updateAlbum } from "~~/server/utils/albums"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkAlbumMember } from "~~/server/utils/projectAccess"
import { AlbumUpdateSchema } from "~~/shared/types/albums"

export default defineMcpTool({
  name: "update_album",
  description:
    "Change an album's title, month, year, category or the sort order of its media. Values you leave out stay as they are; a null categoryId takes the album out of its category.",
  inputSchema: AlbumUpdateSchema.extend({ albumId: z.string() }),
  annotations: { idempotentHint: true, openWorldHint: false },
  handler: async ({ albumId, ...changes }, event) => {
    await checkAlbumMember(mcpUserId(event), albumId)
    await updateAlbum(albumId, changes)
    const { album } = await getAlbumWithMedia(albumId)
    return { album }
  },
})
