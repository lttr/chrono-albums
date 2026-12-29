---
status: draft
references:
  - "Review of commit f12bcb1"
---

# Potential improvements

Found in a review of the whole project on 2026-12-26. Nothing here is decided or started. Each section says what is wrong and what must be true at the end. Tick the box when the "Done when" line holds.

Suggested order: sections 1 to 7 as one PR with tests, then 9, then the rest.

## Bugs reproduced on the dev server

### 1. Original photos expose GPS

**Declined** by decision 13 in [the photo metadata intent](../2026-12-29_photo-metadata/intent.md): the coordinates are public.

`/m/<slug>/original` is public and serves the stored file with its EXIF location. The full size has no EXIF. This matters most for albums that show children.

**To decide:** the proposal is to strip only the location from public downloads and keep the stored originals intact. The catch: people who download their own photos lose the location too.

**Done when:** no public URL returns a photo with GPS data, and a test covers it.

### 2. Albums without a category disappear

- [ ] Done

Once a project has a category, `server/api/projects/by-slug/[slug].get.ts` returns `albums: []`, so the public project page doesn't list albums without a category.

**Done when:** the public project page lists categories and also the albums outside them.

### 3. Videos ignore Range requests

- [ ] Done

`/m/<slug>` answers a Range request with 200 and the whole file. `blob.serve` of NuxtHub also loads the whole file into memory first. Seeking suffers, and Safari generally needs Range support to play video (not tested in Safari).

**Done when:** a Range request returns 206 with only the requested bytes, and the file is streamed from the disk.

### 4. The "still processing" response is cached for a year

- [ ] Done

`server/routes/m/[...path].ts` sets `Cache-Control: public, max-age=31536000, immutable` before it knows the result, so the 202 for a video in transcoding carries it. A browser or Cloudflare may keep the 202 after the video is ready. From the code, the 404 responses that follow the header have the same problem, and so does the original video served after a failed transcode.

**Done when:** only final files are cached as immutable.

### 5. Video jobs can hang forever

- [ ] Done

`recoverStuckJobs` returns a job interrupted on its third attempt to `pending`, but `claimNextJob` skips jobs with no attempts left. The video stays in processing with no error.

**Done when:** such a job ends as `failed` and its media has `processing = -1`.

### 6. Sorting is off

- [ ] Done

- By name, `IMG_10` comes before `IMG_9`.
- By date, photos without a date come first.
- From the code, covers use other rules than the album page: `fileName` instead of `originalName`, and `createdAt` for a missing date. The cover can differ from the first photo.

**Done when:** names sort naturally, photos without a date have a deliberate place, and the API, the browser and covers share the same rules.

## Problems found only by reading the code

### 7. Long transcodes can run twice

- [ ] Done

A job over 5 minutes counts as stuck and returns to the queue while ffmpeg still runs. A second run then writes to the same temp files.

**Done when:** a running job is never started again, however long it takes.

### 8. Cleanup of failed jobs never runs

- [ ] Done

`cleanupFailedJobBlobs` looks for an old `completedAt`, but `failJob` doesn't set it. **Don't fix only that:** the cleanup deletes the original, which is the only playable copy after a failed transcode.

**To decide:** remove the cleanup, or delete only job records and keep the originals.

**Done when:** old failed jobs are cleaned up and no video loses its only copy.

## Improvements

### 9. Delete and edit in the admin

- [ ] Done

`docs/permissions.md` allows deleting and editing, but the web admin can't delete albums or media, or rename albums. MCP can already delete media and edit albums, so parts of the server code exist. Projects and categories have no delete or edit either.

**Done when:** the admin offers the actions in `docs/permissions.md`, limited by role, and deleting removes the files too.

### 10. Backups

- [ ] Done

`docs/production-deployment.md` only lists options. `rsync` or `tar` of a live SQLite file can give a corrupt copy. `VACUUM INTO` or Litestream is safe.

**Done when:** the database and uploads are backed up on a schedule outside the server, and a restore was tried.

### 11. CI

- [ ] Done

Only local git hooks run the checks.

**Done when:** a GitHub Action runs `vp run verify` on every pull request.

### 12. Album covers

- [ ] Done

The project, category and timeline routes repeat the cover logic, and each loads every media row, including the inline previews, to pick one cover per album. Fits together with section 6.

**Done when:** one shared helper picks covers, and the query returns one row per album.

### 13. Smaller things

- [ ] Public pages are fully in Czech. `app/pages/a/[slug].vue` ("Album has no photos yet."), `VideoGridItem.vue` ("Processing...") and the lightbox ("Download") have English text.
- [ ] `README.md` lists the roles owner, editor and viewer. The app has owner and member.
- [ ] The quick start in `README.md` includes `vp run db:seed`. Without it, creating a project in mock mode returns 500, because the mock user isn't in the database.
