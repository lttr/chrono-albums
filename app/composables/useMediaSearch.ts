import type { LocationQuery } from "vue-router"
import type { SearchScope } from "~~/shared/types/search"

/** Filters by their name in the page URL. */
export interface SearchFilters {
  q: string
  osoba: string
  misto: string
  rok: string
}

/** Search in a project or an album. The URL holds the state. */
export async function useMediaSearch(scope: SearchScope) {
  const route = useRoute()
  const router = useRouter()

  const filters = computed(() => readFilters(route.query))
  const isActive = computed(() => hasFilters(filters.value))
  const isOpen = ref(isActive.value)

  // Back and forward open and close the search too, but clearing the last
  // filter by hand doesn't close it
  let ownChange = false
  watch(isActive, (active) => {
    isOpen.value = active || (ownChange && isOpen.value)
  })

  async function setFilters(changes: Partial<SearchFilters>) {
    const next = { ...filters.value, ...changes }
    const query = {
      ...route.query,
      ...Object.fromEntries(
        Object.entries(next).map(([name, value]) => [
          name,
          value.trim() || undefined,
        ]),
      ),
    }
    ownChange = true
    // One step back leaves the search, whatever was typed meanwhile
    await (isActive.value ? router.replace({ query }) : router.push({ query }))
    await nextTick()
    ownChange = false
  }

  async function toggle() {
    isOpen.value = !isOpen.value
    if (!isOpen.value && isActive.value) {
      await setFilters({ q: "", osoba: "", misto: "", rok: "" })
    }
  }

  const fetchPage = (offset: number) =>
    $fetch("/api/search", {
      query: {
        ...scope,
        q: filters.value.q || undefined,
        person: filters.value.osoba || undefined,
        place: filters.value.misto || undefined,
        year: filters.value.rok || undefined,
        offset,
      },
    })
  type SearchPage = Awaited<ReturnType<typeof fetchPage>>

  const extra = shallowRef<SearchPage["media"]>([])
  const isLoadingMore = ref(false)
  const { data, error } = await useAsyncData(
    `search:${scope.project ?? ""}:${scope.album ?? ""}`,
    async () => (isActive.value ? fetchPage(0) : null),
    { watch: [filters] },
  )
  // The next pages belong to the first one
  watch(data, () => {
    extra.value = []
  })

  const media = computed(() => [...(data.value?.media ?? []), ...extra.value])
  // Until the first results come, pages keep their own content
  const hasResult = computed(
    () => isActive.value && Boolean(data.value ?? error.value),
  )
  const total = computed(() => data.value?.total ?? 0)

  async function loadMore() {
    const first = data.value
    isLoadingMore.value = true
    try {
      const page = await fetchPage(media.value.length)
      if (data.value === first) {
        extra.value = [...extra.value, ...page.media]
      }
    } finally {
      isLoadingMore.value = false
    }
  }

  return {
    scope,
    filters,
    isActive,
    hasResult,
    isOpen,
    media,
    total,
    error,
    isLoadingMore,
    setFilters,
    toggle,
    loadMore,
  }
}

export type MediaSearch = Awaited<ReturnType<typeof useMediaSearch>>

function readFilters(query: LocationQuery): SearchFilters {
  const read = (name: keyof SearchFilters) => {
    const value = query[name]
    return (Array.isArray(value) ? value[0] : value) ?? ""
  }
  return {
    q: read("q"),
    osoba: read("osoba"),
    misto: read("misto"),
    rok: read("rok"),
  }
}

function hasFilters(filters: SearchFilters) {
  return Object.values(filters).some((value) => value.trim() !== "")
}
