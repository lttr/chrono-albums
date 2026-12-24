import * as z from "zod"

export const CategoryFormSchema = z.object({
  name: z
    .string()
    .check(
      z.minLength(1, "Název kategorie je povinný"),
      z.maxLength(100, "Název kategorie je příliš dlouhý"),
    ),
})
