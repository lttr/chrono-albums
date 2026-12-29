import * as z from "zod"
import { MAX_YEAR, MIN_YEAR } from "../utils/pragueTime.ts"

const slug = z.string().min(1).max(100).optional()
// A cleared field comes as an empty string
const filter = z
  .string()
  .trim()
  .max(200)
  .transform((value) => value || undefined)
  .optional()

const ScopeShape = z.object({ project: slug, album: slug })

const hasOneScope = ({ project, album }: z.infer<typeof ScopeShape>) =>
  (project === undefined) !== (album === undefined)
const SCOPE_ERROR = "Either project or album is required"

/** Slug of the project or the album to search. */
export const SearchScopeSchema = ScopeShape.refine(hasOneScope, SCOPE_ERROR)

export const SearchQuerySchema = ScopeShape.extend({
  q: filter,
  /** Exact name */
  person: filter,
  /** Exact name */
  place: filter,
  year: z.coerce.number().int().min(MIN_YEAR).max(MAX_YEAR).optional(),
  offset: z.coerce.number().int().min(0).default(0),
})
  .refine(hasOneScope, SCOPE_ERROR)
  .refine(
    ({ q, person, place, year }) => q ?? person ?? place ?? year,
    "At least one filter is required",
  )

export type SearchScope = z.infer<typeof SearchScopeSchema>
export type SearchQuery = z.infer<typeof SearchQuerySchema>
