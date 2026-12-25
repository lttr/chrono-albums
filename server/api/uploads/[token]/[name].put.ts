import {
  createError,
  defineEventHandler,
  getRequestHeader,
  getRouterParam,
  setResponseStatus,
  useRuntimeConfig,
} from "nuxt/server"
import { ingestImage, photoError } from "~~/server/utils/media"
import { videoType } from "~~/server/utils/photoFile"
import { checkAlbumMember } from "~~/server/utils/projectAccess"
import { readUploadToken } from "~~/server/utils/uploadToken"
import { ingestVideo } from "~~/server/utils/videoUpload"
import { UPLOAD_CONTRACT } from "~~/shared/constants/photoFormat"

const { maxBytes, videos } = UPLOAD_CONTRACT.accepts
// Enough to tell the file type
const HEAD_BYTES = 12

/** Add one photo or video to the album of the token, which `create_upload_url` made. */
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

  const { albumId } = claims
  const { head, body } = await readHead(event.req.body)
  if (head.length === 0) {
    throw createError({ status: 400, message: "The request has no file" })
  }

  const mimeType = videoType(head)
  const limit = mimeType ? videos.maxBytes : maxBytes
  if (Number(getRequestHeader(event, "content-length")) > limit) {
    throw tooLarge(limit)
  }
  const content = limited(body, limit)
  const media = mimeType
    ? await ingestVideo({ albumId, fileName, mimeType, content })
    : await ingestImage({ albumId, fileName, file: await readAll(content) })
  if (media.status === "created") {
    setResponseStatus(event, 201)
  }
  return media
})

/** Read the first bytes, and return them with the whole body. */
async function readHead(stream: ReadableStream<Uint8Array> | null) {
  const chunks = (stream ?? new ReadableStream<Uint8Array>()).values()
  let head: Buffer = Buffer.alloc(0)
  let ended = stream === null
  while (!ended && head.length < HEAD_BYTES) {
    // oxlint-disable-next-line no-await-in-loop -- the chunks come in order
    const { done, value } = await chunks.next()
    if (done) {
      ended = true
    } else {
      head = Buffer.concat([head, value])
    }
  }

  async function* body() {
    yield head
    if (!ended) {
      yield* chunks
    }
  }
  return { head, body: body() }
}

/** Stop at the limit: the length of the body can be undeclared. */
async function* limited(body: AsyncIterable<Uint8Array>, limit: number) {
  let size = 0
  for await (const chunk of body) {
    size += chunk.length
    if (size > limit) {
      throw tooLarge(limit)
    }
    yield chunk
  }
}

async function readAll(content: AsyncIterable<Uint8Array>) {
  const chunks: Uint8Array[] = []
  for await (const chunk of content) {
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function tooLarge(limit: number) {
  return photoError(
    413,
    limit === maxBytes
      ? `The file is over ${limit} bytes. Encode the source photo as in ifYouMustEncode and send it again.`
      : `The video is over ${limit} bytes. Make it smaller and send it again.`,
  )
}
