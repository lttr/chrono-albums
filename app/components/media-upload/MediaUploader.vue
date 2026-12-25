<template>
  <div class="p-flow">
    <section class="p-flow">
      <DropZone :has-error @files-selected="onFilesSelected" />
    </section>
    <section v-if="validFilesCount > 0" class="p-flow p-secondary-text-regular">
      <span>
        Nahráno {{ uploadedFilesCount }} z {{ validFilesCount }} souborů
      </span>
      <span v-if="invalidFilesCount > 0">
        ({{ invalidFilesCount }} souborů nebylo možné nahrát)
      </span>
    </section>
    <section>
      <FileList :file-statuses />
    </section>
  </div>
</template>

<script lang="ts" setup>
import DropZone from "~/components/media-upload/DropZone.vue"
import FileList from "~/components/media-upload/FileList.vue"
import type { AlbumSearchParams } from "~~/shared/types/albums"
import { MAX_FILES, ImageSchema, VideoSchema } from "~~/shared/types/media"
import type { FileStatus, MediaUploadData } from "./types"
import { formatError } from "~~/shared/utils/errors"
import { convertInTurn } from "./convert"
import { parseExifData } from "./exif"
import { withHeicType } from "./heic"
import type { NewMedia, NewAlbum } from "~~/shared/types/db"

const { params } = defineProps<{
  params: AlbumSearchParams
}>()

const maxFiles = MAX_FILES
const { polite, assertive } = useAnnouncer()

const fileStatuses = ref<FileStatus[]>([])

const uploadedFilesCount = computed(() => {
  return fileStatuses.value.filter((file) => file.status === "success").length
})

const validFilesCount = computed(() => {
  return fileStatuses.value.filter((file) => file.valid).length
})

const invalidFilesCount = computed(() => {
  return fileStatuses.value.filter((file) => !file.valid).length
})

//
// Errors
//

const hasError = ref(false)
const errorMessage = ref("")
let errorTimeout: number | null = null
// Clear error state
const clearError = () => {
  hasError.value = false
  errorMessage.value = ""
}
// Set error with auto-clear
const setError = (message: string) => {
  // Clear any existing timeout
  if (errorTimeout) {
    window.clearTimeout(errorTimeout)
  }

  // Set new error
  errorMessage.value = message
  assertive(message)
  hasError.value = true
  // emit("error", message)

  // Set timeout to clear error after 3 seconds
  errorTimeout = window.setTimeout(() => {
    clearError()
  }, 3000)
}

//
// File processing
//

// Limit concurrent uploads to avoid overwhelming the server
const UPLOAD_CONCURRENCY = 3

async function processWithLimit<T>(
  items: T[],
  fn: (item: T) => Promise<void>,
  limit: number,
) {
  const executing: Promise<void>[] = []
  for (const item of items) {
    const p = fn(item).then(() => {
      executing.splice(executing.indexOf(p), 1)
    })
    executing.push(p)
    if (executing.length >= limit) {
      // oxlint-disable-next-line no-await-in-loop -- waiting here is what limits the concurrency
      await Promise.race(executing)
    }
  }
  await Promise.all(executing)
}

async function onFilesSelected(files: File[]) {
  if (fileStatuses.value.length + files.length > maxFiles) {
    setError(
      `Promiň, ale je povoleno nahrávat maximálně ${maxFiles} souborů najednou.`,
    )
    return
  }

  const newFileStatuses = files.map(withHeicType).map((file) => {
    const kind = file.type.startsWith("image/") ? "image" : "video"
    let validationResult
    if (kind === "image") {
      validationResult = ImageSchema.safeParse(file)
    } else {
      validationResult = VideoSchema.safeParse(file)
    }
    let error
    if (!validationResult.success) {
      error = formatError(validationResult.error)
    }
    return {
      error,
      file,
      id: crypto.randomUUID(),
      status: "pending" as const,
      kind,
      valid: validationResult.success,
    } satisfies FileStatus
  })

  fileStatuses.value = [...fileStatuses.value, ...newFileStatuses]

  await processWithLimit(
    newFileStatuses.filter((f) => f.valid),
    (fileStatus) =>
      processValidFile(fileStatuses.value.find((s) => s.id === fileStatus.id)!),
    UPLOAD_CONCURRENCY,
  )
  polite(
    `Nahráno ${uploadedFilesCount.value} z ${fileStatuses.value.length} souborů`,
  )
}

//
// Processing
//

/** Read the metadata and make a JPEG that fits the limits. */
async function prepareImage(source: File): Promise<Partial<MediaUploadData>> {
  const exifData = await parseExifData(source)
  const file = await convertInTurn(source)
  return {
    file,
    fileSize: file.size,
    // Still a HEIC if the browser couldn't convert it
    mimeType: file.type,
    // The server stores every photo as JPEG
    fileName: `${source.name.split(".")[0]}.jpg`,
    dateTaken: exifData.dateTaken,
    location: exifData.gps,
  }
}

async function processValidFile(fileStatus: FileStatus): Promise<void> {
  // update status
  fileStatus.status = "uploading"

  try {
    const imageUploadData =
      fileStatus.kind === "image" ? await prepareImage(fileStatus.file) : {}

    if (imageUploadData.file?.type === "image/jpeg") {
      fileStatus.preview = imageUploadData.file
    }

    const mediaUploadData: MediaUploadData = {
      originalName: fileStatus.file.name,
      album: params,
      albumId: params.id,
      file: fileStatus.file,
      fileName: fileStatus.file.name,
      fileSize: fileStatus.file.size,
      id: fileStatus.id,
      kind: fileStatus.kind,
      mimeType: fileStatus.file.type,
      projectId: params.projectId,
      ...imageUploadData,
    }

    // upload file first, then post metadata with variant info
    await createAlbum(mediaUploadData)
    const uploadResponse = await uploadFile(mediaUploadData)

    // Update mediaUploadData with variant info from server
    if (uploadResponse) {
      mediaUploadData.lqip = uploadResponse.lqip
      mediaUploadData.thumbnailPath = uploadResponse.thumbnailPath
      mediaUploadData.fullPath = uploadResponse.fullPath
      mediaUploadData.originalPath = uploadResponse.originalPath
      mediaUploadData.posterPath = uploadResponse.posterPath
      mediaUploadData.duration = uploadResponse.duration
      mediaUploadData.fileSize =
        uploadResponse.fileSize ?? mediaUploadData.fileSize
      fileStatus.lqip = uploadResponse.lqip
      if (uploadResponse.width) {
        mediaUploadData.width = uploadResponse.width
      }
      if (uploadResponse.height) {
        mediaUploadData.height = uploadResponse.height
      }
    }

    await postMetadata(mediaUploadData)
    fileStatus.status = "success"
  } catch (error) {
    fileStatus.status = "error"
    if (error instanceof Error) {
      fileStatus.error = error.message || "Upload failed"
      console.error("Upload error:", error.message)
    } else {
      fileStatus.error = "Upload failed"
      console.error("Upload error:", error)
    }
    setError(fileStatus.error)
  }
}

//
// Upload a single file
//

async function createAlbum(data: MediaUploadData) {
  try {
    await $fetch("/api/albums", {
      method: "POST",
      body: data.album satisfies NewAlbum,
    })
  } catch (error) {
    console.error("Failed to create album:", error)
    throw error
  }
}

async function postMetadata(data: MediaUploadData) {
  try {
    const metadata = {
      id: data.id,
      albumId: data.album.id,
      kind: data.kind,
      dateTaken: data.dateTaken?.toISOString(),
      fileName: data.fileName,
      fileSize: data.fileSize,
      height: data.height,
      width: data.width,
      mimeType: data.kind === "image" ? "image/jpeg" : data.mimeType,
      originalName: data.originalName,
      locationLat: data.location?.Latitude,
      locationLon: data.location?.Longitude,
      locationAlt: data.location?.Altitude,
      // Image variant data
      lqip: data.lqip,
      thumbnailPath: data.thumbnailPath,
      fullPath: data.fullPath,
      originalPath: data.originalPath,
      posterPath: data.posterPath,
      duration: data.duration,
    } satisfies NewMedia

    await $fetch("/api/media", {
      method: "POST",
      body: metadata,
    })
  } catch (error) {
    console.error("Failed to post metadata:", error)
    throw error
  }
}

interface UploadResponse {
  success: boolean
  id: string
  lqip?: string
  thumbnailPath?: string
  fullPath?: string
  originalPath?: string
  posterPath?: string
  duration?: number
  fileSize?: number
  width?: number
  height?: number
}

async function uploadFile(data: MediaUploadData): Promise<UploadResponse> {
  const formData = new FormData()
  const file = new File([data.file], data.fileName, {
    type: data.mimeType,
  })
  formData.append("file", file)
  formData.append("id", data.id)

  return await $fetch<UploadResponse>("/api/upload", {
    method: "POST",
    query: { albumId: data.albumId },
    body: formData,
  })
}
</script>

<style scoped></style>
