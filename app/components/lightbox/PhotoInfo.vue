<template>
  <aside
    class="photo-info"
    tabindex="0"
    aria-label="Informace"
    :aria-busy="!info && !error"
    @wheel.stop
  >
    <!-- PhotoSwipe cancels the wheel, which would stop the scrolling. This is
      inside, because a comment beside the root breaks $el in development. -->
    <button
      type="button"
      class="close"
      aria-label="Zavřít informace"
      title="Zavřít informace"
      @click="$emit('close')"
    >
      <Icon name="uil-times" aria-hidden="true" />
    </button>

    <template v-if="info">
      <p v-if="info.description" class="description">{{ info.description }}</p>
      <dl class="rows">
        <template v-if="info.people.length">
          <dt>Lidé</dt>
          <dd>
            <template v-for="(person, index) of info.people" :key="person.slug">
              <template v-if="index > 0">, </template>
              <NuxtLink class="link" :to="`/o/${person.slug}`">{{
                person.name
              }}</NuxtLink>
            </template>
          </dd>
        </template>
        <template v-for="row of rows" :key="row.label">
          <dt>{{ row.label }}</dt>
          <dd>{{ row.value }}</dd>
        </template>
        <template v-if="showAlbum">
          <dt>Album</dt>
          <dd>
            <NuxtLink class="link" :to="`/a/${info.album.slug}`">{{
              info.album.title
            }}</NuxtLink>
          </dd>
        </template>
      </dl>
    </template>
    <p v-else-if="error" class="message">Informace se nepodařilo načíst.</p>
  </aside>
</template>

<script setup lang="ts">
import {
  formatCamera,
  formatLocation,
  formatPhotoDate,
  formatPlace,
} from "~/utils/photoInfo"

const { slug } = defineProps<{
  slug: string
  /** Link to the album, for pages with photos of more albums */
  showAlbum?: boolean
}>()

defineEmits<{ close: [] }>()

const { data, error } = useLazyFetch(() => `/api/media/by-slug/${slug}`)

// Never the data of the previous photo while the next ones load
const info = computed(() =>
  data.value?.slug === slug ? data.value : undefined,
)

const rows = computed(() => {
  if (!info.value) {
    return []
  }
  const { dateTaken, datePrecision, place, location, fileName, exif } =
    info.value
  return [
    {
      label: "Datum",
      value: dateTaken && formatPhotoDate(dateTaken, datePrecision),
    },
    { label: "Místo", value: place && formatPlace(place) },
    { label: "GPS", value: location && formatLocation(location) },
    { label: "Soubor", value: fileName },
    { label: "Fotoaparát", value: formatCamera(exif) },
  ].filter((row) => row.value)
})
</script>

<style scoped>
/* useLightbox leaves the photo the space that this element doesn't take */
.photo-info {
  position: absolute;
  z-index: 20;
  right: 0;
  bottom: 0;
  width: 320px;
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding: var(--space-4) var(--space-3);
  background: var(--surface-0);
  color: var(--text-color-1);
  font-size: var(--font-size-0);
  overflow-wrap: anywhere;
  /* PhotoSwipe turns off all touch gestures */
  touch-action: pan-y;
}

@media (max-width: 639px) {
  .photo-info {
    width: 100%;
    height: min(50%, 20rem);
    padding: var(--space-3);
  }
}

.photo-info:focus-visible {
  outline: 2px solid var(--brand-color);
  outline-offset: -2px;
}

.close {
  position: sticky;
  top: 0;
  float: right;
  display: flex;
  padding: var(--space-1);
  border: none;
  background: var(--surface-0);
  box-shadow: none;
  color: var(--text-color-2);
  font-size: 1.5rem;
  cursor: pointer;
}

.close:hover {
  color: var(--text-color-1);
}

.description {
  margin: 0 0 var(--space-4);
}

.rows {
  margin: 0;
}

.rows dt {
  color: var(--text-color-2);
  font-size: var(--font-size--1);
}

.rows dd {
  margin: 0 0 var(--space-3);
}

.link {
  color: inherit;
  text-decoration: underline;
}

.link:hover {
  color: var(--brand-color);
}

/* Labels beside the values, the sheet is low */
@media (max-width: 639px) {
  .rows {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--space-2) var(--space-3);
    align-items: baseline;
  }

  .rows dd {
    margin: 0;
  }
}

.message {
  margin: 0;
  color: var(--text-color-2);
}
</style>
