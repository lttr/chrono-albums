import {
  createError,
  defineEventHandler,
  getRequestHeader,
  getRouterParam,
  setResponseStatus,
  useRuntimeConfig,
} from "nuxt/server"
import { ingestImage, photoError } from "~~/server/utils/media"
import { checkAlbumMember } from "~~/server/utils/projectAccess"
import { readUploadToken } from "~~/server/utils/uploadToken"
import { UPLOAD_CONTRACT } from "~~/shared/constants/photoFormat"

const { maxBytes } = UPLOAD_CONTRACT.accepts

/** Add one photo to the album of the token, which `create_upload_url` made. */
export default defineEventHandler(async (event) => {
  const claims = readUploadToken(
    getRouterParam(event, "token") ?? "",
    useRuntimeConfig().auth.secret,
  )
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

  const fileName = getRouterParam(event, "name", { decode: true })
  if (!fileName) {
    throw createError({ status: 400, message: "No file name in the URL" })
  }

  if (Number(getRequestHeader(event, "content-length")) > maxBytes) {
    throw tooLarge()
  }
  const file = await readFile(event.req.body)
  if (file.length === 0) {
    throw createError({ status: 400, message: "The request has no file" })
  }

  const photo = await ingestImage({ albumId: claims.albumId, fileName, file })
  if (photo.status === "created") {
    setResponseStatus(event, 201)
  }
  return photo
})

/** Read the body, but no more than the limit: its length can be undeclared. */
async function readFile(body: ReadableStream<Uint8Array> | null) {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of body ?? []) {
    size += chunk.length
    if (size > maxBytes) {
      throw tooLarge()
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function tooLarge() {
  return photoError(
    413,
    `The file is over ${maxBytes} bytes. Encode the source photo as in ifYouMustEncode and send it again.`,
  )
}
