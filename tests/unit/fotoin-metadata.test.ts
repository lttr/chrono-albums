import { execFile, execFileSync, spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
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
        ('2014/vyber/a.jpg', '${hash("a")}', null),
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

  function convert(folder: string, ...args: string[]) {
    const command = [
      "scripts/fotoin-metadata.ts",
      `--db=${join(dir, "fotoin.db")}`,
      `--source=${dir}`,
      `--folder=${folder}`,
      ...args,
    ]
    return new Promise<{ status: unknown; stdout: string; stderr: string }>(
      (resolve) => {
        execFile(process.execPath, command, (error, stdout, stderr) => {
          resolve({ status: error?.code ?? 0, stdout, stderr })
        })
      },
    )
  }

  it("converts one folder", async () => {
    const { stdout, stderr } = await convert("2014")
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

  it(
    "splits a folder too big for one import",
    { timeout: 30_000 },
    async () => {
      mkdirSync(join(dir, "2016", "z"), { recursive: true })
      const db = new DatabaseSync(join(dir, "fotoin.db"))
      const addMedia = db.prepare("insert into media values (?, 'photo', null)")
      const addPath = db.prepare("insert into media_path values (?, ?, null)")
      for (let index = 0; index < 501; index++) {
        const id = index.toString(16).padStart(64, "0")
        // The first and the last photo have the same name
        const path =
          index === 500
            ? "2016/z/000.jpg"
            : `2016/${String(index).padStart(3, "0")}.jpg`
        copyFileSync(join(dir, "2014", "a.jpg"), join(dir, path))
        addMedia.run(id)
        addPath.run(path, id)
      }
      db.close()

      const [whole, one, two, three] = await Promise.all([
        convert("2016"),
        convert("2016", "--part=1"),
        convert("2016", "--part=2"),
        convert("2016", "--part=3"),
      ])
      expect(whole.status).toBe(1)
      expect(whole.stdout).toBe("")
      expect(whole.stderr).toContain("--part 1 to --part 2")
      expect(three.status).toBe(2)

      const [first, second] = [one, two].map(
        ({ stdout }) => MetadataImportSchema.parse(JSON.parse(stdout)).photos,
      )
      expect(first).toHaveLength(500)
      expect(second).toHaveLength(1)
      expect(first![0]!.fileName).toBeUndefined()
      expect(first![1]!.fileName).toBe("001.jpg")
      expect(second![0]!.fileName).toBeUndefined()
    },
  )

  it("fails for a folder without photos", async () => {
    const { status, stdout } = await convert("1999")
    expect(status).toBe(1)
    expect(stdout).toBe("")
  })
})
