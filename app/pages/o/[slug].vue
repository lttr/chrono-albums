<template>
  <div class="person-page">
    <template v-if="data">
      <header class="person-header">
        <nav>
          <NuxtLink class="link" :to="`/p/${data.project.slug}`">
            {{ data.project.name }}
          </NuxtLink>
        </nav>
        <h1>{{ data.person.name }}</h1>
        <p class="count">{{ formatPhotoCount(data.person.count) }}</p>
      </header>
      <MediaGallery :media="data.media" by-year />
    </template>
    <p v-if="error" class="error-state">Osoba nenalezena.</p>
  </div>
</template>

<script setup lang="ts">
import MediaGallery from "~/components/lightbox/MediaGallery.vue"
import { formatPhotoCount } from "~/utils/photoInfo"

definePageMeta({
  layout: "gallery",
})

const route = useRoute("o-slug")
const { data, error } = await useFetch(
  `/api/people/by-slug/${route.params.slug}`,
)

useHead({
  title: () => data.value?.person.name ?? "Osoba",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
})
</script>

<style scoped>
.person-page {
  max-width: 1400px;
  margin: 0 auto;
  padding: var(--space-4);
}

.person-header {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-bottom: var(--space-6);
}

.person-header h1 {
  margin: 0;
  font-size: var(--font-size-4);
  font-weight: 600;
}

.link {
  color: var(--text-color-2);
  font-size: var(--font-size--1);
  text-decoration: underline;
}

.link:hover {
  color: var(--text-color-1);
}

.count {
  margin: 0;
  color: var(--text-color-2);
}

.error-state {
  color: var(--red-6);
  font-style: italic;
  text-align: center;
  padding: var(--space-8) 0;
}
</style>
