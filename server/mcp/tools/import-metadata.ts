import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { z } from "zod"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { importMetadata } from "~~/server/utils/metadataImport"
import { checkAlbumMember } from "~~/server/utils/projectAccess"
import { PhotoMetadataSchema } from "~~/shared/types/metadata"

export default defineMcpTool({
  name: "import_metadata",
  description:
    "Set descriptions, people, places, tags and dates of up to 20 photos in an album. Replaces all imported metadata of each matched photo, so a value you leave out ends up empty. Photos match by sha256, else by a fileName that is unique in the album. For whole albums use metadataUrl from create_upload_url, see the import-metadata skill.",
  inputSchema: z.object({
    albumId: z.string(),
    photos: z.array(PhotoMetadataSchema).min(1).max(20),
    dryRun: z
      .boolean()
      .default(false)
      .describe("Only report what would match, write nothing"),
  }),
  annotations: {
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  handler: async ({ albumId, photos, dryRun }, event) => {
    await checkAlbumMember(mcpUserId(event), albumId)
    return importMetadata(albumId, photos, { dryRun })
  },
})
