---
name: upload-album
description: Upload a folder of photos and videos to a Chrono Albums album from the shell. Use when the user wants to make an album from local photos or add photos to an existing one.
---

# Upload photos to an album

Needs a shell with `curl`. `pcr` (Photo Cruiser) prepares the photos that don't fit yet; `pcr skill` prints its manual.

Read every limit from the result of `create_upload_url`. This recipe names the fields and never the numbers.

## 1. Get the album and the URL

1. Find the album with `list_albums`, or make it with `create_album`. Note its media count from `get_album`.
2. Call `create_upload_url`. The URL takes the whole batch, for this album only, until `expiresAt`. It is a secret: don't print it or save it in a project.

## 2. Sort the files

Only take the files the user means.

Send a video in one of `accepts.videos.mimeTypes` as it is, up to `accepts.videos.maxBytes`; the server makes the version for the web. Leave out other videos and name them in the report. The rest of this step is about photos.

`pcr info FILE --json` gives the format and size in pixels, and says in `rejected` whether the user marked the photo as rejected. Leave rejected photos out here, unless the user named that very photo: `pcr export` only skips them in folders, not among files.

`pcr edits FILE --json` says in `dirty` whether the photo has edits that its file lacks.

| File                                                              | What to do      |
| ----------------------------------------------------------------- | --------------- |
| JPEG within `accepts.maxBytes` and `accepts.maxSide`, not `dirty` | Send as it is   |
| The same, but surely straight from a camera and big               | May go to `pcr` |
| HEIC, PNG and other formats, too many bytes or pixels, or `dirty` | Export first    |

`pcr` copies a camera JPEG unless encoding makes it much smaller. When you are not sure where a JPEG comes from, send it as it is: each encoding loses quality.

When metadata will follow (the `import-metadata` skill), send every file that fits as it is, camera JPEGs too. The import finds photos by their content, and an exported file matches only by its name.

## 3. Export the rest, once

Use the values of `accepts.ifYouMustEncode`, and a temp folder that is empty or doesn't exist:

```bash
pcr export FILES... -o "$out" --max-side <maxSide> --quality <quality> --no-star --json > "$report"
```

Exit code 4 means that some photos failed; the others are exported. Read the report before you go on:

- `failed` is a count. The failed photos are in `files` with `"action": "failed"` and an `error`. Try each one again alone. If it fails again, don't send it.
- `unreadable` lists files `pcr` doesn't know. If one is a photo (some RAW formats, for example), convert it with another tool that keeps the metadata in `accepts.keepMetadata`. Ignore the others.

Never drop a photo silently: name every one that you didn't send, with the reason.

Without `pcr`, use any converter that keeps that metadata, and encode from the source photo.

## 4. Send one file and check it

```bash
curl -sS --globoff --fail-with-body -T IMG_1.jpg "$url/"
```

The slash at the end makes curl append the file name. Look at the answer before you send the rest:

- `dateTaken` and `hasLocation` match the source photo (`exiftool` or `pcr info` shows it).
- `warnings` is empty, or the source photo lacks the same data.
- `width` and `height` match the source photo, scaled down to `accepts.maxSide` if it was bigger.

## 5. Send the rest, three at a time

```bash
send() {
  answer=$(curl -sS --globoff --fail-with-body --retry 3 -T "$1" "$url/" 2>&1) && ok=ok || ok=failed
  printf '%s\t%s\t%s\n' "$ok" "$1" "$(printf %s "$answer" | tr '\n' ' ')" >> "$results"
}
export -f send; export url results
printf '%s\0' "${files[@]}" | xargs -0 -P 3 -I {} bash -c 'send "$1"' _ {}
```

- Sending the same file again is safe: the answer is `already-exists`, and nothing is stored twice. A new export of a photo is a different file and would be added as a second photo, so repeat with the files you already have.
- 401: the URL has expired. Get a new one and send the files that are left.
- 413, 415 or 422: the message says how to fix the file, and `data.accepts` repeats the limits.

## 6. Final check

1. Count the different `id`s in the answers. Two identical files get the same `id` and make one photo.
2. The `mediaCount` from `get_album` must be the count from step 1 plus the answers with `created`.
3. Report how many photos were added, which were already there, and which were not sent and why. Delete the temp folder.
