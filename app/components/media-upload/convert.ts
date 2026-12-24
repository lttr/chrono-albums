import { ORIGINAL_PHOTO } from "~~/shared/constants/photoFormat"
import { MAX_IMAGE_SIZE_BYTES } from "~~/shared/types/media"
import { readJpegInfo } from "~~/shared/utils/jpeg"
import type { ConvertRequest, ConvertResponse } from "./convert.worker"
import { isHeic } from "./heic"

// Slow phones need tens of seconds. A worker that ran out of memory may never
// answer.
const TIMEOUT = 120_000

// One at a time: a decoded photo takes hundreds of megabytes
let last: Promise<unknown> = Promise.resolve()

/**
 * Convert a HEIC to JPEG and shrink a JPEG over the limits. The file comes
 * back unchanged if it fits, or if this fails: the server converts it then.
 */
export function convertInTurn(file: File): Promise<Blob> {
  const result = last.then(async () => {
    try {
      return (await needsWork(file)) ? await convertInWorker(file) : file
    } catch (error) {
      console.warn("The browser can't convert the photo:", error)
      return file
    }
  })
  last = result
  return result
}

async function needsWork(file: File) {
  if (isHeic(file) || file.size > MAX_IMAGE_SIZE_BYTES) {
    return true
  }
  const info = readJpegInfo(new Uint8Array(await file.arrayBuffer()))
  return !!info && Math.max(info.width, info.height) > ORIGINAL_PHOTO.maxSide
}

/** Each photo gets its own worker, because only its end frees the memory. */
async function convertInWorker(file: File): Promise<Blob> {
  const worker = new Worker(new URL("./convert.worker.ts", import.meta.url), {
    type: "module",
  })
  let timer: number | undefined
  try {
    const { jpeg, error } = await new Promise<ConvertResponse>(
      (resolve, reject) => {
        worker.addEventListener(
          "message",
          ({ data }: MessageEvent<ConvertResponse>) => resolve(data),
        )
        worker.addEventListener("error", ({ message }) =>
          reject(new Error(message || "The worker failed")),
        )
        timer = window.setTimeout(
          () => reject(new Error("The conversion took too long")),
          TIMEOUT,
        )
        const request: ConvertRequest = { file, isHeic: isHeic(file) }
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker has none
        worker.postMessage(request)
      },
    )
    if (error) {
      throw new Error(error)
    }
    return jpeg ?? file
  } finally {
    window.clearTimeout(timer)
    worker.terminate()
  }
}
