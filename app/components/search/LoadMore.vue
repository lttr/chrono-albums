<template>
  <button
    v-if="search.media.value.length < search.total.value"
    type="button"
    class="p-button-secondary load-more"
    :disabled="search.isLoadingMore.value"
    @click="search.loadMore()"
  >
    Zobrazit další
  </button>
</template>

<script setup lang="ts">
import type { MediaSearch } from "~/composables/useMediaSearch"

defineProps<{ search: MediaSearch }>()
</script>

<style scoped>
.load-more {
  display: block;
  margin: var(--space-4) auto 0;
}
</style>
