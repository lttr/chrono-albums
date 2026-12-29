import {
  createError,
  defineEventHandler,
  getQuery,
  getRequestHeader,
  getRouterParam,
} from "nuxt/server"
import { z } from "zod"
import { importMetadata } from "~~/server/utils/metadataImport"
import { limited, readAll } from "~~/server/utils/requestBody"
import { checkUploadToken } from "~~/server/utils/uploadAccess"
import {
  MAX_IMPORT_BYTES,
  MetadataImportSchema,
} from "~~/shared/types/metadata"

// Anything else is an error, so a typo in a trial doesn't write
const QuerySchema = z.strictObject({
  dryRun: z.enum(["true", "false"]).default("false"),
})

/** Import metadata of photos to the album of the token, which `create_upload_url` made. */
export default defineEventHandler(async (event) => {
  const { albumId } = await checkUploadToken(getRouterParam(event, "token"))
  const { dryRun } = parsed(QuerySchema, getQuery(event))

  if (Number(getRequestHeader(event, "content-length")) > MAX_IMPORT_BYTES) {
    throw tooLarge(MAX_IMPORT_BYTES)
  }
  const { body } = event.req
  const bytes = body
    ? await readAll(limited(body.values(), MAX_IMPORT_BYTES, tooLarge))
    : Buffer.alloc(0)
  const { photos } = parsed(MetadataImportSchema, parseJson(bytes.toString()))
  return importMetadata(albumId, photos, { dryRun: dryRun === "true" })
})

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw createError({ status: 400, message: "The body is not JSON" })
  }
}

function parsed<T extends z.ZodType>(schema: T, value: unknown) {
  const result = schema.safeParse(value)
  if (!result.success) {
    // Enough to fix it; a wrong format can have an error in every photo
    const { issues } = result.error
    const lines = z.prettifyError({ issues: issues.slice(0, 20) })
    throw createError({
      status: 400,
      message: `Invalid metadata, ${issues.length} errors:\n${lines}`,
    })
  }
  return result.data
}

function tooLarge(limit: number) {
  return createError({
    status: 413,
    message: `The metadata are over ${limit} bytes. Send the photos in several requests.`,
  })
}
