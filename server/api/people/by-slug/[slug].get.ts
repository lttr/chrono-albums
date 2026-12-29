import { createError, defineEventHandler, getRouterParam } from "nuxt/server"
import { and, eq, inArray } from "drizzle-orm"
import { db, schema } from "hub:db"
import { mediaAcrossAlbums, withUrls } from "~~/server/utils/mediaList"

export default defineEventHandler(async (event) => {
  const { person, project, mediaPerson } = schema
  const found = await db
    .select({
      id: person.id,
      name: person.name,
      projectId: person.projectId,
      projectName: project.name,
      projectSlug: project.slug,
    })
    .from(person)
    .innerJoin(project, eq(project.id, person.projectId))
    .where(eq(person.slug, getRouterParam(event, "slug") ?? ""))
    .get()

  const media = found
    ? await mediaAcrossAlbums(
        and(
          eq(schema.album.projectId, found.projectId),
          inArray(
            schema.media.id,
            db
              .select({ id: mediaPerson.mediaId })
              .from(mediaPerson)
              .where(eq(mediaPerson.personId, found.id)),
          ),
        ),
      )
    : []
  // The import keeps people without photos, so their URL survives
  if (!found || media.length === 0) {
    throw createError({ status: 404, message: "Person not found" })
  }

  return {
    person: { name: found.name, count: media.length },
    project: { name: found.projectName, slug: found.projectSlug },
    media: media.map(withUrls),
  }
})
