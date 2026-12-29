/**
 * Turns one folder of the fotoin database into the import format of
 * `POST /api/metadata/[token]`. Reads only. Needs `exiftool`.
 *
 * node scripts/fotoin-metadata.ts --db <fotoin.db> --source <photos> --folder 2014 > 2014.json
 */
import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { parseArgs } from "node:util"
import { z } from "zod"
import {
  MetadataImportSchema,
  type DatePrecision,
  type PhotoMetadata,
} from "../shared/types/metadata.ts"

const { values: options } = parseArgs({
  options: {
    db: { type: "string" },
    source: { type: "string" },
    folder: { type: "string" },
  },
})
const { db: dbPath, source, folder } = options
if (!dbPath || !source || !folder) {
  console.error(
    "Usage: node scripts/fotoin-metadata.ts --db <fotoin.db> --source <photos> --folder <folder>",
  )
  process.exit(2)
}

const PhotoRow = z.object({
  id: z.string(),
  path: z.string(),
  taken_at: z.string().nullable(),
  text_cs: z.string().nullable(),
  city_cs: z.string().nullable(),
  region_cs: z.string().nullable(),
  country_cs: z.string().nullable(),
})
const NameRow = z.object({ media_id: z.string(), name: z.string() })
const FileTags = z.array(
  z.object({
    SourceFile: z.string(),
    // One tag comes as a string, more as an array; a number stays a number
    Subject: z.unknown().optional(),
    Keywords: z.unknown().optional(),
  }),
)

const db = new DatabaseSync(dbPath, { readOnly: true })
const prefix = `${folder.replace(/\/+$/, "")}/`
const inFolder = `select media_id from media_path
  where missing_since is null and substr(path, 1, length(:prefix)) = :prefix`

const photos = z.array(PhotoRow).parse(
  db
    .prepare(
      `select m.id, mp.path, m.taken_at, d.text_cs, p.city_cs, p.region_cs, p.country_cs
      from media_path mp
      join media m on m.id = mp.media_id
      left join description d on d.media_id = m.id
      left join place p on p.media_id = m.id
      where m.kind = 'photo' and mp.missing_since is null
        and substr(mp.path, 1, length(:prefix)) = :prefix
      order by mp.path`,
    )
    .all({ prefix }),
)
if (photos.length === 0) {
  console.error(`No photos in the folder ${prefix}`)
  process.exit(1)
}

const people = namesByPhoto(
  // Named faces from left to right, then people named without a face
  `select media_id, name from (
    select f.media_id, p.name, 0 as faceless, json_extract(f.bbox, '$[0]') as x
    from face f join person p on p.id = f.person_id
    union all
    select mp.media_id, p.name, 1, p.name
    from media_person mp join person p on p.id = mp.person_id
  ) where media_id in (${inFolder}) order by media_id, faceless, x`,
)
const tags = namesByPhoto(
  `select d.media_id, coalesce(target.label, t.label) as name
  from description d, json_each(d.tags) j
  join tag t on t.key = j.value
  left join tag target on target.key = t.merged_into
  where d.media_id in (${inFolder})
    and coalesce(target.label, t.label) is not null
    and coalesce(target.state, t.state) != 'rejected'
  order by d.media_id, j.key`,
)
db.close()

const precisions = readPrecisions(photos.map(({ path }) => join(source, path)))

const entries = photos.map((photo): PhotoMetadata => {
  const place = photo.city_cs
    ? {
        name: photo.city_cs,
        region: photo.region_cs ?? undefined,
        country: photo.country_cs ?? undefined,
      }
    : undefined
  return {
    sha256: photo.id,
    fileName: photo.path.split("/").at(-1),
    description: photo.text_cs?.trim() || undefined,
    people: people.get(photo.id),
    place,
    tags: tags.get(photo.id),
    date: photo.taken_at ?? undefined,
    datePrecision: photo.taken_at
      ? precisions.get(join(source, photo.path))
      : undefined,
  }
})

const result = MetadataImportSchema.safeParse({ photos: entries })
if (!result.success) {
  console.error(z.prettifyError(result.error))
  process.exit(1)
}
console.log(JSON.stringify(result.data, null, 2))

const counts: [string, (photo: PhotoMetadata) => unknown][] = [
  ["description", (photo) => photo.description],
  ["people", (photo) => photo.people],
  ["place", (photo) => photo.place],
  ["tags", (photo) => photo.tags],
  ["date", (photo) => photo.date],
  ["date known to the month", (photo) => photo.datePrecision === "month"],
  ["date known to the year", (photo) => photo.datePrecision === "year"],
]
console.error(`${prefix} ${entries.length} photos`)
for (const [label, has] of counts) {
  console.error(`  ${label}: ${entries.filter(has).length}`)
}

/** Names of each photo in the order of the query, without repeated ones. */
function namesByPhoto(sql: string) {
  const rows = z.array(NameRow).parse(db.prepare(sql).all({ prefix }))
  const names = new Map<string, string[]>()
  for (const { media_id: id, name } of rows) {
    const list = names.get(id) ?? []
    if (!list.includes(name)) {
      list.push(name)
    }
    names.set(id, list)
  }
  return names
}

/** Only tags in the files say that a date is approximate. */
function readPrecisions(paths: string[]) {
  const output = execFileSync(
    "exiftool",
    ["-json", "-Subject", "-Keywords", "-charset", "iptc=UTF8", "-@", "-"],
    { input: paths.join("\n"), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  )
  const precision = new Map<string, DatePrecision>()
  for (const file of FileTags.parse(JSON.parse(output))) {
    const labels = new Set([file.Subject, file.Keywords].flat())
    if (labels.has("Datum přibližné (rok)")) {
      precision.set(file.SourceFile, "year")
    } else if (labels.has("Datum přibližné (měsíc)")) {
      precision.set(file.SourceFile, "month")
    }
  }
  return precision
}
