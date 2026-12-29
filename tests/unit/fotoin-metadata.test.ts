import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { MetadataImportSchema } from "~~/shared/types/metadata"

const hasExiftool = spawnSync("exiftool", ["-ver"]).status === 0
const hash = (letter: string) => letter.repeat(64)

// The tables of fotoin, only with the columns that the script reads
const SCHEMA = `
  create table media (id text primary key, kind text, taken_at text);
  create table media_path (path text primary key, media_id text, missing_since text);
  create table person (id integer primary key, name text);
  create table face (media_id text, bbox text, person_id integer);
  create table media_person (media_id text, person_id integer);
  create table description (media_id text, text_cs text, tags text);
  create table tag (key text primary key, label text, state text, merged_into text);
  create table place (media_id text primary key, city_cs text, region_cs text, country_cs text);
`

describe.skipIf(!hasExiftool)("fotoin conversion", () => {
  let dir: string

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "fotoin-"))
    mkdirSync(join(dir, "2014"))
    const jpeg = sharp({
      create: { width: 8, height: 8, channels: 3, background: "red" },
    }).jpeg()
    await jpeg.clone().toFile(join(dir, "2014", "a.jpg"))
    await jpeg.clone().toFile(join(dir, "2014", "b.jpg"))
    execFileSync("exiftool", [
      "-q",
      "-overwrite_original",
      "-Subject=Calendar",
      "-Subject=Datum přibližné (rok)",
      join(dir, "2014", "b.jpg"),
    ])

    const db = new DatabaseSync(join(dir, "fotoin.db"))
    db.exec(SCHEMA)
    db.exec(`
      insert into media values
        ('${hash("a")}', 'photo', '2014-02-01T10:00:00'),
        ('${hash("b")}', 'photo', '2014-07-01T12:00:00'),
        ('${hash("c")}', 'photo', '2015-07-01T12:00:00');
      insert into media_path values
        ('2014/a.jpg', '${hash("a")}', null), ('2014/b.jpg', '${hash("b")}', null),
        ('2014/gone.jpg', '${hash("c")}', '2020'), ('20145/c.jpg', '${hash("c")}', null);
      insert into person values (1, 'Right'), (2, 'Left'), (3, 'Hidden');
      insert into face values
        ('${hash("a")}', '[200.5, 0, 9, 9]', 1), ('${hash("a")}', '[30, 0, 9, 9]', 2),
        ('${hash("a")}', '[90, 0, 9, 9]', null), ('${hash("a")}', '[300, 0, 9, 9]', 2);
      insert into media_person values ('${hash("a")}', 3);
      insert into description values ('${hash("a")}', 'Popis.', '["hill", "old", "bad"]');
      insert into tag values
        ('hill', 'kopec', 'new', null), ('old', 'starý', 'new', 'fresh'),
        ('fresh', 'nový', 'approved', null), ('bad', 'špatný', 'rejected', null);
      insert into place values ('${hash("a")}', 'Město', 'Kraj', 'Česko');
    `)
    db.close()
  })

  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  function convert(folder: string) {
    return spawnSync(
      process.execPath,
      [
        "scripts/fotoin-metadata.ts",
        `--db=${join(dir, "fotoin.db")}`,
        `--source=${dir}`,
        `--folder=${folder}`,
      ],
      { encoding: "utf8" },
    )
  }

  it("converts one folder", () => {
    const { stdout, stderr } = convert("2014")
    const { photos } = MetadataImportSchema.parse(JSON.parse(stdout))
    expect(photos).toEqual([
      {
        sha256: hash("a"),
        fileName: "a.jpg",
        description: "Popis.",
        people: ["Left", "Right", "Hidden"],
        place: { name: "Město", region: "Kraj", country: "Česko" },
        tags: ["kopec", "nový"],
        date: "2014-02-01T10:00:00",
      },
      {
        sha256: hash("b"),
        fileName: "b.jpg",
        date: "2014-07-01T12:00:00",
        datePrecision: "year",
      },
    ])
    expect(stderr).toContain("date known to the year: 1")
  })

  it("fails for a folder without photos", () => {
    const { status, stdout } = convert("1999")
    expect(status).toBe(1)
    expect(stdout).toBe("")
  })
})
