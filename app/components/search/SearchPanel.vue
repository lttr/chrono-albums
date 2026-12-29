<template>
  <div role="search" class="search">
    <form class="fields" @submit.prevent="submitText">
      <label class="field text">
        <span>Text</span>
        <input
          ref="input"
          v-model="text"
          type="search"
          maxlength="200"
          autocomplete="off"
          @input="submitSoon()"
        />
      </label>
      <label v-for="select of selects" :key="select.name" class="field">
        <span>{{ select.label }}</span>
        <select
          :value="search.filters.value[select.name]"
          @change="
            search.setFilters({
              [select.name]: ($event.target as HTMLSelectElement).value,
            })
          "
        >
          <option value="">Vše</option>
          <option
            v-for="option of select.options"
            :key="option"
            :value="option"
          >
            {{ option }}
          </option>
        </select>
      </label>
    </form>
    <p v-if="search.isActive.value" class="summary" role="status">
      <template v-if="!search.hasResult.value">Hledám…</template>
      <template v-else-if="search.error.value">Hledání se nepovedlo.</template>
      <template v-else-if="search.total.value === 0">
        Nic nenalezeno.
      </template>
      <template v-else> Nalezeno: {{ search.total.value }} </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { useTimeoutFn } from "@vueuse/core"
import type { MediaSearch } from "~/composables/useMediaSearch"

const { search } = defineProps<{ search: MediaSearch }>()

const { data: available } = useLazyFetch("/api/search/filters", {
  query: search.scope,
})

const selects = computed(() => {
  const { osoba, misto, rok } = search.filters.value
  const { people = [], places = [], years = [] } = available.value ?? {}
  return [
    { name: "osoba", label: "Osoba", options: withCurrent(people, osoba) },
    { name: "misto", label: "Místo", options: withCurrent(places, misto) },
    { name: "rok", label: "Rok", options: withCurrent(years.map(String), rok) },
  ] as const
})

/** The value from the URL shows before the options load, or without them. */
function withCurrent(options: string[], current: string) {
  return !current || options.includes(current) ? options : [current, ...options]
}

const text = ref(search.filters.value.q)
const input = useTemplateRef("input")

function submitText() {
  if (text.value.trim() !== search.filters.value.q) {
    void search.setFilters({ q: text.value })
  }
}
// Every start resets the time, and closing the panel stops it
const { start: submitSoon } = useTimeoutFn(submitText, 300, {
  immediate: false,
})

// Back and forward change the URL, typing is already ahead of it
watch(
  () => search.filters.value.q,
  (q) => {
    if (document.activeElement !== input.value) {
      text.value = q
    }
  },
)

onMounted(() => {
  if (!search.isActive.value) {
    input.value?.focus()
  }
})
</script>

<style scoped>
.search {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.fields {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.field {
  display: flex;
  flex: 1 1 140px;
  flex-direction: column;
  gap: var(--space-1);
  max-width: 240px;
  font-size: var(--font-size--1);
  color: var(--text-color-2);
}

.text {
  flex: 2 1 240px;
  max-width: 480px;
}

.field input,
.field select {
  width: 100%;
  font-size: var(--font-size-0);
}

.summary {
  margin: 0;
  color: var(--text-color-2);
}
</style>
