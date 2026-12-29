import { defineNitroPlugin } from "nitropack/runtime"
import { and, eq, isNotNull, isNull } from "drizzle-orm"
import { db, schema } from "hub:db"
import { readOriginal } from "../utils/media"

/** Read the originals of photos added before the app kept their hash and EXIF. */
export default defineNitroPlugin(() => {
  // Give server time to fully initialize
  setTimeout(() => {
    readOriginals().catch((error: unknown) => {
      console.error("[read-originals] Failed:", error)
    })
  }, 3000)
})

async function readOriginals() {
  const photos = await db
    .select({ id: schema.media.id, originalPath: schema.media.originalPath })
    .from(schema.media)
    .where(
      and(
        eq(schema.media.kind, "image"),
        isNull(schema.media.contentHash),
        isNotNull(schema.media.originalPath),
      ),
    )
  let done = 0
  for (const { id, originalPath } of photos) {
    // oxlint-disable-next-line no-await-in-loop -- one photo at a time keeps memory low
    const original = await readOriginal(originalPath!)
    if (original) {
      // oxlint-disable-next-line no-await-in-loop
      await db.update(schema.media).set(original).where(eq(schema.media.id, id))
      done += 1
    }
  }
  if (photos.length > 0) {
    console.log(`[read-originals] Read ${done} of ${photos.length} photos`)
  }
}
