import { convertPhoto } from "./convertPhoto"

export interface ConvertRequest {
  file: File
  isHeic: boolean
}
export interface ConvertResponse {
  jpeg?: Blob
  error?: string
}

self.addEventListener(
  "message",
  async ({ data }: MessageEvent<ConvertRequest>) => {
    const response: ConvertResponse = {}
    try {
      const file = new Uint8Array(await data.file.arrayBuffer())
      const jpeg = await convertPhoto(file, data.isHeic)
      response.jpeg = jpeg && new Blob([jpeg], { type: "image/jpeg" })
    } catch (error) {
      response.error = String(error)
    }
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker has none
    self.postMessage(response)
  },
)
