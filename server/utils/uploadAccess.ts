import { createError, useRuntimeConfig } from "nuxt/server"
import { checkAlbumMember } from "~~/server/utils/projectAccess"
import { readUploadToken } from "~~/server/utils/uploadToken"

/**
 * Claims of a valid token from `create_upload_url`. Responds with 401 for any
 * other, and with 403 when its user isn't a member any more.
 */
export async function checkUploadToken(token: string | undefined) {
  const claims = readUploadToken(token ?? "", useRuntimeConfig().auth.secret)
  if (!claims) {
    throw createError({ status: 401, message: "Invalid upload URL" })
  }
  if (claims.expiresAt <= Date.now()) {
    throw createError({
      status: 401,
      message:
        "The upload URL has expired. Get a new one with create_upload_url.",
    })
  }
  // The user may have lost access since the URL was made
  await checkAlbumMember(claims.userId, claims.albumId)
  return claims
}
