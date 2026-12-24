import { defineMcpTool } from "@nuxtjs/mcp-toolkit/server"
import { getRequestURL, useRuntimeConfig } from "nuxt/server"
import { z } from "zod"
import { mcpUserId } from "~~/server/utils/mcpAuth"
import { checkAlbumMember } from "~~/server/utils/projectAccess"
import { createUploadToken } from "~~/server/utils/uploadToken"
import { UPLOAD_CONTRACT } from "~~/shared/constants/photoFormat"

const VALID_FOR = 60 * 60 * 1000

export default defineMcpTool({
  name: "create_upload_url",
  description:
    'Get a URL for adding photos to an album from a shell, and the format they must have. One URL takes any number of photos for one hour. Send each file with: curl --fail-with-body -T IMG_1.jpg "<url>/" (with the slash, curl appends the file name). The URL is a secret. Videos are not supported.',
  inputSchema: z.object({ albumId: z.string() }),
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ albumId }, event) => {
    const userId = mcpUserId(event)
    await checkAlbumMember(userId, albumId)
    const expiresAt = Date.now() + VALID_FOR
    const token = createUploadToken(
      { albumId, userId, expiresAt },
      useRuntimeConfig().auth.secret,
    )
    // The proxy ends TLS, so the request itself arrives over http
    const { origin } = getRequestURL(event, { xForwardedProto: true })
    return {
      url: `${origin}/api/uploads/${token}`,
      expiresAt: new Date(expiresAt).toISOString(),
      ...UPLOAD_CONTRACT,
    }
  },
})
