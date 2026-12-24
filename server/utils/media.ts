import { parse } from "node:path"
import { createError } from "nuxt/server"
import { eq } from "drizzle-orm"
import sharp from "sharp"
import type { z } from "zod"
import { blob } from "hub:blob"
import { db, schema } from "hub:db"
import type { mediaInsertSchema } from "~~/server/db/schema"
import {
  generateVariants,
  type GenerateVariantsResult,
} from "~~/server/utils/image-variants"
import {
  isHeif,
  isJpeg,
  photoId,
  readPhotoExif,
} from "~~/server/utils/photoFile"
import { generateSlug } from "~~/server/utils/slug"
import {
  FULL_PHOTO,
  ORIGINAL_PHOTO,
  UPLOAD_CONTRACT,
} from "~~/shared/constants/photoFormat"

type NewMediaRecord = z.infer<typeof mediaInsertSchema>

interface PhotoUpload {
  albumId: string
  fileName: string
  file: Buffer
}

/**
 * Add a photo to an album: store its files and its record. The same file sent
 * again changes nothing. Doesn't check access, see `checkAlbumMember`.
 */
export async function ingestImage({ albumId, fileName, file }: PhotoUpload) {
  if (!isJpeg(file)) {
    throw photoError(
      415,
      isHeif(file)
        ? "HEIC is not accepted. Convert the photo to JPEG, keep its metadata and send it again."
        : "The file is not a JPEG. Convert the photo to JPEG and send it again.",
    )
  }

  // Before any encoding, so a retry costs nothing
  const id = photoId(albumId, file)
  const existing = await findPhoto(id)
  if (existing) {
    return describePhoto(existing, "already-exists")
  }

  const damaged = (error: unknown) => {
    console.error(`Failed to decode ${fileName}:`, error)
    return photoError(
      415,
      "The JPEG can't be decoded, it is probably damaged. Export it again from the source photo.",
    )
  }
  const size = await sharp(file)
    .metadata()
    .catch((error: unknown) => {
      throw damaged(error)
    })
  // Not scaled down here: the client has the source, and encodes only once
  if (Math.max(size.width, size.height) > ORIGINAL_PHOTO.maxSide) {
    throw photoError(
      422,
      `The photo has ${size.width} × ${size.height} px, but the longer side can have ${ORIGINAL_PHOTO.maxSide} px at most. Export it again from the source photo as in ifYouMustEncode.`,
    )
  }
  const generated = await generateVariants(file).catch((error: unknown) => {
    throw damaged(error)
  })
  const { dateTaken, location } = readPhotoExif(file)

  const isNew = await createMedia({
    id,
    albumId,
    kind: "image",
    mimeType: "image/jpeg",
    fileName: `${parse(fileName).name}.jpg`,
    originalName: fileName,
    fileSize: generated.variants.original.length,
    dateTaken,
    locationLat: location?.lat,
    locationLon: location?.lon,
    locationAlt: location?.alt,
    ...(await storeVariants(id, generated)),
  })
  const photo = await findPhoto(id)
  if (!photo) {
    throw createError({ status: 500, message: "Failed to store the photo" })
  }
  return describePhoto(photo, isNew ? "created" : "already-exists")
}

/** Store the files of a photo and return the values its record needs. */
export async function storeVariants(
  id: string,
  { variants, metadata }: GenerateVariantsResult,
) {
  const originalPath = `photos/${id}-original.jpg`
  const fullPath = `photos/${id}-full.jpg`
  const thumbnailPath = `photos/${id}-thumb.webp`

  await Promise.all([
    blob.put(originalPath, variants.original, { addRandomSuffix: false }),
    blob.put(fullPath, variants.full, { addRandomSuffix: false }),
    blob.put(thumbnailPath, variants.thumbnail, { addRandomSuffix: false }),
  ])

  return {
    lqip: variants.lqip,
    thumbnailPath,
    fullPath,
    originalPath,
    width: metadata.width,
    height: metadata.height,
  }
}

/** Create a media record; `false` when one with the ID exists. */
export async function createMedia(values: NewMediaRecord) {
  const created = await db
    .insert(schema.media)
    .values({ ...values, slug: generateSlug() })
    .onConflictDoNothing({ target: schema.media.id })
    .returning({ id: schema.media.id })
  return created.length > 0
}

/** Error that tells the client which photos are accepted. */
export function photoError(status: number, message: string) {
  return createError({
    status,
    message,
    data: { accepts: UPLOAD_CONTRACT.accepts },
  })
}

function findPhoto(id: string) {
  return db
    .select({
      id: schema.media.id,
      width: schema.media.width,
      height: schema.media.height,
      dateTaken: schema.media.dateTaken,
      locationLat: schema.media.locationLat,
    })
    .from(schema.media)
    .where(eq(schema.media.id, id))
    .get()
}

type Photo = NonNullable<Awaited<ReturnType<typeof findPhoto>>>

function describePhoto(photo: Photo, status: "created" | "already-exists") {
  const longerSide = Math.max(photo.width ?? 0, photo.height ?? 0)
  const warnings = []
  if (!photo.dateTaken) {
    warnings.push(
      "No date taken (EXIF DateTimeOriginal), so the photo can't be sorted by date. If the source photo has one, the conversion lost it.",
    )
  }
  if (longerSide < FULL_PHOTO.maxSide) {
    warnings.push(
      `The longer side has only ${longerSide} px, less than the ${FULL_PHOTO.maxSide} px shown on the web. If the source photo is bigger, the conversion made it too small.`,
    )
  }
  return {
    id: photo.id,
    status,
    width: photo.width,
    height: photo.height,
    dateTaken: photo.dateTaken,
    hasLocation: photo.locationLat !== null,
    warnings,
  }
}
