<template>
  <div class="file-item">
    <div class="media">
      <Icon v-if="fileStatus.kind === 'image'" name="uil-image" />
      <Icon v-if="fileStatus.kind === 'video'" name="uil-video" />
      <div class="name" :title="fileStatus.file.name">
        {{ fileStatus.file.name }}
      </div>
      <div class="preview">
        <template v-if="!fileStatus.error">
          <img
            v-if="fileStatus.kind === 'image' && imageUrl"
            :src="imageUrl"
            alt=""
          />
          <video v-if="fileStatus?.kind === 'video'">
            <source :src="previewUrl" />
          </video>
        </template>
      </div>
      <div class="status-icon">
        <div v-if="fileStatus.status === 'pending'" class="pending">
          <Icon name="uil:clock" title="Čeká ve frontě" />
        </div>
        <div v-if="fileStatus.status === 'uploading'" class="uploading">
          <Icon name="uil:spinner-alt" class="spin" title="Nahrávání..." />
        </div>
        <div v-if="fileStatus.status === 'success'" class="success">
          <Icon name="uil:check-circle" />
        </div>
        <div v-if="fileStatus.error" class="error">
          <Icon
            name="uil:exclamation-triangle"
            class="icon"
            :title="fileStatus.error"
          />
        </div>
      </div>
    </div>
    <div class="error-text">
      <pre>{{ fileStatus.error }}</pre>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { isHeic } from "./heic"
import type { FileStatus } from "./types"

const { fileStatus } = defineProps<{
  fileStatus: FileStatus
}>()

const previewUrl = computed(() => {
  return URL.createObjectURL(fileStatus.preview ?? fileStatus.file)
})

// Most browsers can't show a HEIC, so it waits for the converted photo, or for
// the preview from the server
const imageUrl = computed(() =>
  isHeic(fileStatus.file) && !fileStatus.preview
    ? fileStatus.lqip
    : previewUrl.value,
)

onUnmounted(() => {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
  }
})
</script>

<style scoped>
.file-item {
  border: var(--border-1);
  border-radius: var(--radius-3);
  padding-inline: var(--space-3);
  padding-block: var(--space-1);
  max-width: var(--size-content-3);
}

.media {
  display: grid;
  grid-template-columns: 1em repeat(3, minmax(5rem, 1fr));
  align-items: center;
  gap: var(--space-3);
}

.preview * {
  height: 2rem;
}

.name {
  font-size: var(--font-size--1);
  max-width: 15ch;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pending {
  color: var(--text-2);
}

.uploading {
  color: var(--link-color);
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.error {
  color: var(--error-alert-color);
}

.success {
  color: var(--positive-color);
}

.error-text {
  color: var(--error-alert-color);
  font-size: var(--font-size--2);
  margin-inline: var(--space-5);
}
</style>
