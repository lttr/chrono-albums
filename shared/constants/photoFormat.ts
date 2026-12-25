import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
} from "~~/shared/types/media"

/** Limits of the stored original. A JPEG within them is stored unchanged. */
export const ORIGINAL_PHOTO = {
  maxSide: 4032,
  format: "jpeg",
  quality: 92,
} as const

/** Smaller sizes the server makes from each uploaded photo. */
export const FULL_PHOTO = {
  name: "full",
  maxSide: 2000,
  format: "jpeg",
  quality: 85,
} as const
export const THUMB_PHOTO = {
  name: "thumb",
  maxSide: 600,
  format: "webp",
  quality: 75,
} as const

/** What a client should know before it prepares files for upload. */
export const UPLOAD_CONTRACT = {
  accepts: {
    mimeTypes: ["image/jpeg"],
    maxBytes: MAX_IMAGE_SIZE_BYTES,
    maxSide: ORIGINAL_PHOTO.maxSide,
    ifYouMustEncode: ORIGINAL_PHOTO,
    keepMetadata: ["DateTimeOriginal", "GPS", "Orientation", "ICC profile"],
    videos: {
      mimeTypes: ["video/mp4", "video/quicktime"],
      maxBytes: MAX_VIDEO_SIZE_BYTES,
    },
  },
  serverCreates: [FULL_PHOTO, THUMB_PHOTO],
  advice:
    "Send one file per photo, in the best quality within the limits. Don't create the smaller sizes. Don't re-encode a JPEG that already fits. Every accepted file is stored unchanged. Send a video as it is; the server makes the version for the web.",
}
