import * as z from "zod"

export const CategoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .check(
      z.minLength(1, "Název kategorie je povinný"),
      z.maxLength(100, "Název kategorie je příliš dlouhý"),
    ),
})

export type CategoryForm = z.infer<typeof CategoryFormSchema>
