import type { AlbumSearchParams } from "~~/shared/types/albums"
import type { GpsTags } from "~~/shared/types/media"

export interface FileStatus {
  error?: string
  file: File
  id: string
  kind: "video" | "image"
  /** The converted photo, which every browser can show */
  preview?: Blob
  /** Tiny preview from the server, once the photo is uploaded */
  lqip?: string
  status: "pending" | "uploading" | "success" | "error"
  valid: boolean
}

export interface MediaUploadData {
  album: AlbumSearchParams
  albumId: string
  dateTaken?: Date
  file: Blob
  fileName: string
  fileSize: number
  height?: number
  id: string
  kind: "image" | "video"
  location?: GpsTags
  mimeType: string
  originalName: string
  projectId: string
  width?: number
  // Image variant data (populated after upload)
  lqip?: string
  thumbnailPath?: string
  fullPath?: string
  originalPath?: string
  posterPath?: string
  duration?: number
}
