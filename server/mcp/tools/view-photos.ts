import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { blob } from "hub:blob"
import { z } from "zod"
import { getMediaOfAlbum } from "~~/server/utils/albumMedia"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkAlbumMember } from "~~/server/utils/projectAccess"

export default defineMcpTool({
  name: "view_photos",
  description:
    "Look at small versions of photos in an album, for example to suggest a title or pick the best ones. A video shows its first frame. Get the IDs from get_album with includeMedia.",
  inputSchema: z.object({
    albumId: z.string(),
    mediaIds: z.array(z.string()).min(1).max(12),
  }),
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ albumId, mediaIds }, event) => {
    await checkAlbumMember(mcpUserId(event), albumId)
    const media = await getMediaOfAlbum(albumId, [...new Set(mediaIds)])
    const blocks = await Promise.all(
      media.map(async ({ id, originalName, thumbnailPath }) => {
        const file = thumbnailPath ? await blob.get(thumbnailPath) : null
        const name = `${id} ${originalName ?? ""}`.trim()
        if (!file) {
          return [{ type: "text" as const, text: `${name}: no thumbnail` }]
        }
        const data = Buffer.from(await file.arrayBuffer()).toString("base64")
        return [
          { type: "text" as const, text: name },
          { type: "image" as const, data, mimeType: "image/webp" },
        ]
      }),
    )
    return { content: blocks.flat() }
  },
})
