---
status: agent-done
references:
  - "Intent and decisions: intent.md"
  - "Potential improvements, item 1 (original photos expose GPS): ../2026-12-28_potential-improvements/spec.md"
---

# Photo metadata: import, info panel, person pages, search

Three parts, shipped separately in this order:

- **A. Data and import:** nothing visible to visitors yet.
- **B. Info panel** in the lightbox.
- **C. Person pages and search.**

## A. Data and import

### Data model

Imported data lives apart from what the app reads from the file. A repeated import can then replace it whole, and the EXIF date is never lost.

**`media`**, new columns, both `null` until the file was read:

| Column        | Type | Content                                                                                                   |
| ------------- | ---- | --------------------------------------------------------------------------------------------------------- |
| `contentHash` | text | SHA-256 of the stored original, lowercase hex. Photos only. Indexed with `albumId`                         |
| `exif`        | JSON | `camera`, `lens`, `focalLength`, `focalLength35`, `aperture`, `exposureTime`, `iso`; all optional. For display only |

**`media_info`**, at most one row per photo, written only by the import:

| Column                       | Content                                                    |
| ---------------------------- | ---------------------------------------------------------- |
| `mediaId`                    | Primary key                                                |
| `description`                | Text                                                       |
| `place`, `region`, `country` | Names as shown                                             |
| `dateTaken`                  | ISO in UTC, like `media.dateTaken`                         |
| `datePrecision`              | `exact`, `month` or `year`                                 |
| `tags`                       | JSON array of labels                                       |
| `searchText`                 | See Search                                                 |
| `importedAt`                 | Timestamp                                                  |

**`person`**: `id`, `projectId`, `name`, `slug` (from `generateSlug`). Unique on `projectId` + `name`.

**`media_person`**: `mediaId`, `personId`, `position` (order in the photo). Primary key `mediaId` + `personId`, index on `personId`.

Rules:

- The **effective date** is `media_info.dateTaken`, else `media.dateTaken`. Sorting by date, the year filter and the info panel use it.
- `deleteMedia` also deletes `media_info` and `media_person` rows, in the same batch.
- `moveMedia` to an album of another project links the photo to the people of the target project with the same names and creates the missing ones. Otherwise a person page would show photos of another project.

### Reading the file

One helper gets `contentHash` and `exif` from the bytes of a stored original. It is used in three places:

- `ingestImage` (upload URL), which already has the bytes
- `POST /api/media` (web uploader), which reads the stored file. The client can't set the two columns
- A background pass at server start, for photos where `contentHash` is `null`. It goes one photo at a time, and a missing or broken file is logged and skipped

So existing photos need no manual step.

### Import format

```json
{
  "photos": [
    {
      "sha256": "9f2c…",
      "fileName": "kalendar_0001.jpg",
      "description": "Zipi a Tuč se usmívají na vrcholu hory.",
      "people": ["Zipi", "Tuč"],
      "place": { "name": "Ramsau am Dachstein", "region": "Štýrsko", "country": "Rakousko" },
      "tags": ["hora", "zima"],
      "date": "2012-07-01T12:00:00",
      "datePrecision": "year"
    }
  ]
}
```

- At least one of `sha256` and `fileName` is required. Everything else is optional.
- `date` without an offset is Prague time, as in `parseExifDate`. `datePrecision` defaults to `exact` and needs a `date`.
- Unknown keys are an error, so a typo doesn't silently lose data.
- Limits: 500 photos and 1 MB per request, 1,000 characters per description, 50 people and 50 tags per photo.
- The Zod schema is in `shared/types/`, used by the endpoint, the MCP tool and the conversion script.

### Behaviour

One function, `importMetadata(albumId, photos, { dryRun })`, does the work:

1. **Match by `sha256`** within the album. If the album has the same file twice, both get the metadata.
2. **Else match by `fileName`** against `originalName`, exactly, among photos not matched by content. Only a single candidate counts.
3. Two entries for one photo are a conflict, and neither is used.
4. **Replace** the `media_info` row and the `media_person` rows of each matched photo. A field left out of the entry ends up empty. Photos not in the import stay as they are.
5. Find people by exact name in the album's project and create the missing ones.
6. All writes happen in one batch: everything or nothing. Unmatched entries don't stop the rest.

A person left with no photos keeps their row, so the URL survives if they come back. Until then they are not listed and their page answers 404. A person renamed in fotoin becomes a new person with a new URL.

The answer, the same with `dryRun`:

```json
{
  "matchedByContent": 54,
  "matchedByName": ["kalendar_0007.jpg"],
  "unmatched": [],
  "conflicts": [],
  "photosWithoutMetadata": [],
  "newPeople": ["Nora"]
}
```

`matchedByName` lists the names because that match can be wrong: `01.jpg` exists in several years, so data sent to the wrong album would match. After an unchanged upload the list should be empty.

### Endpoint and MCP

- **`POST /api/metadata/[token]`** takes the JSON, with `?dryRun=true` for a trial. The token is the one from `create_upload_url`, so access is checked the same way. This is the path for whole albums, because the data doesn't pass through the agent's context.
- **`create_upload_url`** also returns `metadataUrl`.
- **`import_metadata`**, a new MCP tool, takes `albumId`, the same format and `dryRun`, for at most 20 photos. It suits small fixes.
- **`get_album`** with `includeMedia` also says for each photo whether it has imported metadata.
- **Skill `import-metadata`**: create the file, dry run, check the report, import. The `upload-album` skill gets a note to send files unchanged when metadata will follow.

### Conversion script

`scripts/fotoin-metadata.ts` turns one folder of the fotoin database into the import format:

```bash
node scripts/fotoin-metadata.ts --db <fotoin.db> --source <photos> --folder 2014 > 2014.json
```

- Opens the database read-only and changes nothing.
- `sha256` is fotoin's `media.id`, `fileName` comes from the path.
- People: named faces from left to right, then people named without a face.
- Description from `text_cs`, place from the Czech names, tags from the Czech labels of `description.tags`.
- Date precision comes from the `Datum přibližné (rok)` and `(měsíc)` tags in the files, read with `exiftool`. The fotoin database doesn't have it.
- Prints to stderr how many photos have each kind of data.

### Done when

- [x] Importing the converted 2012 folder into an album with its unchanged files matches all 53 by content.
- [x] Importing again gives the same result. Importing a changed entry replaces it and touches no other photo.
- [x] A dry run writes nothing.
- [x] A wrong token, an expired one and a user who isn't a member are refused.
- [x] Moving a photo to another project leaves no link to a person of the old one.
- [x] Photos uploaded before this change get `contentHash` and `exif` after a restart.

## B. Info panel

### API

`GET /api/media/by-slug/[slug]` is public and returns the file name, effective date and precision, description, place, people (name and slug), GPS and `exif`. It loads when the panel opens, so the album response stays small and every page with a lightbox can use it. Tags are not returned.

### Behaviour

- An info button in the lightbox, next to download. Also the key `i`. Closed by default.
- Once open, the panel stays open while moving between photos and shows each one's data.
- On wide screens it is a column on the right and the photo makes room for it. On phones it is a sheet at the bottom, at most half the height, with its own scrolling.
- `Esc` closes the panel first, then the lightbox.
- The panel is inside the PhotoSwipe element, because PhotoSwipe returns focus that leaves it. Scrolling, dragging and arrow keys inside the panel don't move the photo.
- Videos have the same panel with what is known about them.

Rows, in this order, each left out when empty:

| Row       | Example                                                    |
| --------- | ---------------------------------------------------------- |
| (text)    | Zipi a Tuč se usmívají na vrcholu hory.                    |
| Lidé      | Zipi, Tuč. Links to person pages once part C ships         |
| Datum     | 14. 2. 2012 15:32, or "asi 2012", or "asi únor 2012"       |
| Místo     | Ramsau am Dachstein, Rakousko. The country only outside Česko |
| GPS       | 47.42311, 13.65432, as plain text without a link to a map  |
| Soubor    | 003_cr.jpg                                                 |
| Fotoaparát | Sony DSC-RX100M7, 19 mm, f/4, 1/125 s, ISO 100             |

The original download keeps its GPS, since the coordinates are public by decision 13.

### Done when

- [x] The panel works by mouse, touch and keyboard, at phone and desktop width, in light and dark mode.
- [x] A photo without any metadata shows at least its file name and no empty rows.
- [x] A photo known only to the year never shows a day or time.
- [x] Moving fast between photos never shows the data of another photo.

## C. Person pages and search

### Person pages

- **`/o/[slug]`**, with `GET /api/people/by-slug/[slug]`: name, number of photos, link to the project, and all photos with that person by effective date, grouped by year. Same grid and lightbox as an album. From the info panel, a link leads to the photo's album.
- **"Lidé" on the project page:** names with photo counts, most photos first. Shown also when the project has categories, and left out when it has no people.
- `noindex, nofollow` like the other public pages, and `/o/` added to `public/_robots.txt`.

### Search

- A "Hledat" button on the project and album pages opens a text field and filters for person, place and year. Nothing shows before that. Closing it clears the search.
- The project page searches the whole project and shows results grouped by year. The album page filters its own grid.
- The state is in the URL (`?q=&osoba=&misto=&rok=`), so back, reload and sharing work. A URL with a search opens the page with the search visible.
- `GET /api/search` takes the slug of a project or an album and the filters. It returns photos in the shape of the album response, plus their album, at most 200 at a time with the total count. "Zobrazit další" loads more. At least one filter is required.
- `GET /api/search/filters` returns the people, places and years that exist in the scope.

**How text matches.** `searchText` holds the description, people, place, region, country and tags in lower case, without diacritics and punctuation, with a space before every word. The query is prepared the same way, and every word must match the start of a word: `LIKE '% snezk%'`. So "sarka batoh" finds "Šárka s batohem", and "les" doesn't find "pleso".

This is chosen over SQLite's FTS5 because 819 photos don't need an index, and it avoids triggers and hand-written migrations. Czech inflection is covered only when the start of the word stays the same.

The year filter compares the effective date with the start and end of the year in Prague time.

### Done when

- [x] A person page shows only photos of its own project, and its count matches the list.
- [x] Search ignores case and diacritics and combines text with all filters.
- [x] Searching an album never returns photos from elsewhere.
- [x] `%` and `_` in a query are not wildcards.
- [x] Without opening the search, both pages look as they do today, apart from the button and "Lidé".

## Tests

- **Unit:** matching and conflicts, date and precision, `searchText` and query preparation, EXIF formatting, the conversion script on a small made-up fotoin database.
- **Nuxt:** the info panel with full, partial and no data.
- **E2e:** import with a token, repeated import, dry run, refused access, public person page and search.

No real names or photos in fixtures.

## Docs to update

`docs/data-model.md`, `docs/permissions.md` (import needs a member, new public pages), the MCP server instructions.

## Out of scope

Editing metadata in the app, renaming or merging people, a map, showing tags, better source data, and descriptions of videos.

## Known limits

- Places are the nearest town by GPS. For 44 photos it is more than 5 km away.
- 74 descriptions name nobody, although the people are listed separately.
- Calendar albums should use the sort order `name`, because year-only dates are stored as 1 July. `update_album` can set it.
