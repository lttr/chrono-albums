import * as z from "zod"
import type { Project } from "./db"

export const ProjectFormSchema = z.object({
  name: z
    .string()
    .trim()
    .check(
      z.minLength(1, "Název projektu je povinný"),
      z.maxLength(100, "Název projektu je příliš dlouhý"),
    ),
})

export type ProjectForm = z.infer<typeof ProjectFormSchema>

export interface ProjectResponse {
  projects: Project[]
}
