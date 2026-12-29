---
name: import-metadata
description: Import descriptions, people, places, tags and dates of photos to a Chrono Albums album from the shell. Use when the photos are already in the album and the user has richer data about them than EXIF, for example from a photo database.
---

# Import photo metadata to an album

Needs a shell with `curl`. For at most 20 photos the `import_metadata` tool does the same without a file.

The photos must already be in the album. Upload them first with the `upload-album` skill, unchanged, so they match by content.

## 1. Create the file

```json
{
  "photos": [
    {
      "sha256": "<SHA-256 of the photo file, lowercase hex>",
      "fileName": "IMG_1.jpg",
      "description": "Two friends smile on top of a hill.",
      "people": ["Anna", "Ben"],
      "place": {
        "name": "Ramsau am Dachstein",
        "region": "Štýrsko",
        "country": "Rakousko"
      },
      "tags": ["hill", "winter"],
      "date": "2012-07-01T12:00:00",
      "datePrecision": "year"
    }
  ]
}
```

- Each photo needs `sha256`, `fileName` or both. Everything else is optional. Unknown keys are an error.
- `people` go from left to right. The same name is the same person in the whole project.
- `date` without an offset is Prague time. `datePrecision` is `exact` (default), `month` or `year`. For a date known only to the year, use 1 July 12:00 of that year.
- `tags` are only for search. Visitors see everything else.
- At most 500 photos and 1 MB in one request, 1,000 characters per description, 50 people and 50 tags per photo.

Don't make up data. Leave out what the source doesn't have.

## 2. Dry run

Call `create_upload_url` for the album and take `metadataUrl` from its result. It is valid until `expiresAt`. It is a secret: don't print it or save it in a project.

```bash
curl -sS --fail-with-body -H 'content-type: application/json' --data-binary @metadata.json "$metadataUrl?dryRun=true"
```

A dry run writes nothing and answers with the same report as the import.

## 3. Check the report

- `matchedByContent`: how many entries matched by `sha256`. After an unchanged upload it should be all of them.
- `matchedByName`: entries matched only by the file name. Names such as `01.jpg` exist in many albums, so check that this is the right album and these are the right photos.
- `unmatched`: entries with no photo, or with a name that more photos have. They are skipped.
- `conflicts`: entries that point to the same photo. None of them is used; fix the file.
- `photosWithoutMetadata`: photos of the album that have no imported metadata even after this import.
- `newPeople`: people the import will create. A misspelled name shows up here.

Tell the user about anything unexpected before you go on.

## 4. Import

Send the same request without `?dryRun=true`. Either everything that matched is written, or nothing.

An import replaces all imported metadata of the photos it matches: a field you left out ends up empty. Other photos stay as they are, so it is safe to repeat.

- 400: the message lists the invalid values.
- 401: the URL has expired. Get a new one.
- 413: split the photos into several requests.
