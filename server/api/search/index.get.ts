import { defineEventHandler, getValidatedQuery } from "nuxt/server"
import { searchMedia } from "~~/server/utils/search"
import { SearchQuerySchema } from "~~/shared/types/search"

/** Search photos and videos of a project or an album by its public slug. */
export default defineEventHandler(async (event) =>
  searchMedia(await getValidatedQuery(event, SearchQuerySchema)),
)
