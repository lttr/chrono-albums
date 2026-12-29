<template>
  <div class="gallery">
    <section v-for="group of groups" :key="group.label" class="group">
      <h2 v-if="byYear" class="year">{{ group.label }}</h2>
      <JustifiedGrid
        :media="group.media"
        @open="(index, trigger) => lightbox.open(group.start + index, trigger)"
      />
    </section>
    <Teleport v-if="root && infoOpen && currentSlug" :to="root">
      <PhotoInfo
        ref="panel"
        :slug="currentSlug"
        :show-album="byYear"
        @close="infoOpen = false"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import JustifiedGrid, {
  type MediaItem,
} from "~/components/album/JustifiedGrid.vue"
import PhotoInfo from "~/components/lightbox/PhotoInfo.vue"
import { useLightbox } from "~/composables/useLightbox"
import { groupByYear } from "~/utils/groupByYear"

const { media, byYear = false } = defineProps<{
  media: (MediaItem & { dateTaken: string | null })[]
  /** For photos of more albums, sorted by date */
  byYear?: boolean
}>()

const groups = computed(() =>
  byYear ? groupByYear(media) : [{ label: "", start: 0, media }],
)

const panel = useTemplateRef("panel")
const lightbox = useLightbox(
  computed(() => media),
  computed(() => panel.value?.$el as HTMLElement | undefined),
)
const { root, infoOpen, currentSlug } = lightbox
</script>

<style scoped>
.gallery {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.year {
  margin: 0 0 var(--space-2);
  font-size: var(--font-size-2);
  font-weight: 600;
}
</style>
