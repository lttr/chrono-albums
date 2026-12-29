import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { getAlbumWithMedia } from "~~/server/utils/albums"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkAlbumMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "get_album",
  description:
    "Get one album with its media count, and on request the list of its photos and videos.",
  inputSchema: z.object({
    albumId: z.string(),
    includeMedia: z
      .boolean()
      .default(false)
      .describe(
        "Also list every photo and video, and whether it has imported metadata. Long for a big album.",
      ),
  }),
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ albumId, includeMedia }, event) => {
    await checkAlbumMember(mcpUserId(event), albumId)
    const { album, media } = await getAlbumWithMedia(albumId)
    return {
      album: { ...album, mediaCount: media.length },
      // Without the inline previews and URLs, which only the web needs
      media: includeMedia
        ? media.map((item) => ({
            id: item.id,
            originalName: item.originalName,
            kind: item.kind,
            width: item.width,
            height: item.height,
            dateTaken: item.dateTaken,
            hasMetadata: item.hasMetadata,
          }))
        : undefined,
    }
  },
})
