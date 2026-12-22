import { defineTask } from "nitropack/runtime"
import {
  recoverStuckJobs,
  cleanupOldJobs,
  cleanupFailedJobBlobs,
  getPendingJobCount,
} from "../../utils/job-queue"
import { cleanupOrphanedTempFiles } from "../../utils/video-transcoder"
import { startTranscoding } from "../../utils/video-jobs"

export default defineTask({
  meta: {
    name: "jobs:maintenance",
    description:
      "Recover stuck jobs, cleanup old jobs, temp files, and failed blobs",
  },
  async run() {
    const recovered = await recoverStuckJobs()
    const cleaned = await cleanupOldJobs()
    const blobsCleaned = await cleanupFailedJobBlobs()
    const tempFilesCleaned = await cleanupOrphanedTempFiles()
    const pending = await getPendingJobCount()

    // If we recovered jobs, trigger processing
    if (recovered > 0) {
      startTranscoding()
    }

    return {
      result: "maintenance complete",
      recovered,
      cleaned,
      blobsCleaned,
      tempFilesCleaned,
      pending,
    }
  },
})
