import { createError } from "nuxt/server"
import { and, desc, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { projectIdsOfUser } from "~~/server/utils/projectAccess"
import { generateSlug } from "~~/server/utils/slug"
import type { CategoryForm } from "~~/shared/types/categories"
import type { NewCategory } from "~~/shared/types/db"

/** Categories in the user's projects, or in one of them, newest first. */
export function listCategories(
  userId: string,
  filter: { projectId?: string } = {},
) {
  return db
    .select({
      id: schema.category.id,
      name: schema.category.name,
      slug: schema.category.slug,
      projectId: schema.category.projectId,
    })
    .from(schema.category)
    .where(
      and(
        inArray(schema.category.projectId, projectIdsOfUser(userId)),
        filter.projectId
          ? eq(schema.category.projectId, filter.projectId)
          : undefined,
      ),
    )
    .orderBy(desc(schema.category.createdAt))
}

/** Create a category. Doesn't check access, see `checkProjectMember`. */
export async function createCategory(values: NewCategory) {
  try {
    return await db
      .insert(schema.category)
      .values({ ...values, id: crypto.randomUUID(), slug: generateSlug() })
      .returning({
        id: schema.category.id,
        name: schema.category.name,
        slug: schema.category.slug,
        projectId: schema.category.projectId,
      })
      .get()
  } catch (error) {
    console.error("Error creating category:", error)
    throw createError({
      status: 500,
      message: "Failed to create category",
      data: error instanceof Error ? { message: error.message } : undefined,
    })
  }
}

/** Change a category. Doesn't check access, see `checkCategoryMember`. */
export function updateCategory(id: string, changes: CategoryForm) {
  return db
    .update(schema.category)
    .set(changes)
    .where(eq(schema.category.id, id))
    .returning({
      id: schema.category.id,
      name: schema.category.name,
      slug: schema.category.slug,
      projectId: schema.category.projectId,
    })
    .get()
}

/** Respond with 400 unless the category belongs to the project. */
export async function checkCategoryInProject(
  categoryId: string,
  projectId: string,
) {
  const category = await db
    .select({ id: schema.category.id })
    .from(schema.category)
    .where(
      and(
        eq(schema.category.id, categoryId),
        eq(schema.category.projectId, projectId),
      ),
    )
    .get()
  if (!category) {
    throw createError({
      status: 400,
      message: "Category is not in this project",
    })
  }
}
