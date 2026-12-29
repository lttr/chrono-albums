import * as z from "zod"
// Relative and with the extension, so Node can run the conversion script
import { pragueToUtc } from "../utils/pragueTime.ts"

export const DATE_PRECISIONS = ["exact", "month", "year"] as const
export type DatePrecision = (typeof DATE_PRECISIONS)[number]

export const MAX_IMPORT_PHOTOS = 500
export const MAX_IMPORT_BYTES = 1024 * 1024

const name = z.string().trim().min(1).max(100)

/** Imported metadata of one photo. Unknown keys are errors, so typos show. */
export const PhotoMetadataSchema = z
  .strictObject({
    sha256: z
      .string()
      .regex(/^[\da-f]{64}$/, "Expected SHA-256 in lowercase hex")
      .optional()
      .describe("SHA-256 of the photo file in lowercase hex"),
    fileName: z
      .string()
      .min(1)
      .max(255)
      .optional()
      .describe("Name the photo was uploaded with"),
    description: z.string().trim().min(1).max(1000).optional(),
    people: z
      .array(name)
      .max(50)
      .optional()
      .describe("Names in the order in the photo, from left"),
    place: z
      .strictObject({
        name,
        region: name.optional(),
        country: name.optional(),
      })
      .optional(),
    tags: z
      .array(name)
      .max(50)
      .optional()
      .describe("Used only for search, not shown"),
    date: z
      .string()
      .refine((date) => importDateToUtc(date) !== undefined, "Invalid date")
      .optional()
      .describe("Such as 2012-07-01T12:00:00; Prague time without an offset"),
    datePrecision: z
      .enum(DATE_PRECISIONS)
      .optional()
      .describe("What is known of the date, exact by default"),
  })
  .refine((photo) => photo.sha256 !== undefined || photo.fileName, {
    error: "Either sha256 or fileName is required",
  })
  .refine((photo) => !photo.datePrecision || photo.date !== undefined, {
    error: "datePrecision needs a date",
    path: ["datePrecision"],
  })

export const MetadataImportSchema = z.strictObject({
  photos: z.array(PhotoMetadataSchema).min(1).max(MAX_IMPORT_PHOTOS),
})

export type PhotoMetadata = z.infer<typeof PhotoMetadataSchema>

/** Date of an import in UTC; without an offset it is Prague time. */
export function importDateToUtc(date: string) {
  const [, local, offset] =
    date.match(
      /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(Z|[+-](?:0\d|1[0-4]):[0-5]\d)?$/,
    ) ?? []
  if (!local) {
    return undefined
  }
  const prague = pragueToUtc(local)
  return offset && prague ? new Date(`${local}${offset}`).toISOString() : prague
}
