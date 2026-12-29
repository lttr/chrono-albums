import { defineEventHandler, getValidatedQuery } from "nuxt/server"
import { listFilters } from "~~/server/utils/search"
import { SearchScopeSchema } from "~~/shared/types/search"

export default defineEventHandler(async (event) =>
  listFilters(await getValidatedQuery(event, SearchScopeSchema)),
)
