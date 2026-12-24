---
status: in-progress
references:
  - https://mcp-toolkit.nuxt.dev/1.x/authentication/overview
  - https://mcp-toolkit.nuxt.dev/1.x/core/tools/results
  - https://support.claude.com/en/articles/18534325-send-files-to-connected-apps-and-save-files-from-them
---

# Private MCP server with photo upload

Goal: "Make an album from ~/Photos/trip" works from Claude Code: the agent
creates the album, prepares the photos locally and uploads them.

## Decisions

- **Private server.** No listing in the Connectors Directory, so Claude's native
  file transfer (`io.modelcontextprotocol/files`) is not available. Upload is
  plain HTTP from the agent's shell.
- **`@nuxtjs/mcp-toolkit@1.0.0-beta.16`, pinned.** Its API can still change.
- **One personal bearer token, no OAuth.** `auth.validate` in
  `server/mcp/index.ts` compares it with `NUXT_MCP_TOKEN` and returns
  `{ sub: <user id> }`, the user found by `NUXT_MCP_USER_EMAIL`. Better Auth
  stays on 1.6. In mock auth mode, `sub` is the mock user.
- **The client prepares photos, the server reads EXIF.**

| Step                                   | Where                | Why                                                        |
| -------------------------------------- | -------------------- | ---------------------------------------------------------- |
| HEIC to JPEG, resize, compress, edits  | Client, `pcr export` | Avoids HEIC decoding on the server; uploads are smaller    |
| Date taken and GPS                     | Server, `exifreader` | `pcr export` keeps EXIF in the file, so nothing to pass on |
| Thumbnail, full size, LQIP, dimensions | Server, `sharp`      | One source file, encoded once per size                     |

The server does not depend on `pcr`: it accepts any JPEG up to 10 MB and
rejects HEIC with a message that says to convert it first.

## Toolkit notes (from its docs, not tried here yet)

- `npm view` shows peer dependencies `@modelcontextprotocol/server` ^2.4.0 and
  `@modelcontextprotocol/client` ^2.0.0; check which are optional.
- `server/mcp/index.ts`: `defineMcpServer({ instructions, auth: { validate } })`.
  `validate({ token }, event)` returns claims with a `sub`, or `false`. Handlers
  read them from `event.context.oauth`. An empty configured token must refuse
  every request. Don't authenticate MCP requests in Nuxt middleware.
- The MCP event is an H3 v2 event, also on Nitro 2. The h3 v1 helpers don't work
  on it; use `event.req.headers` and `useRuntimeConfig()` from `nuxt/server`.
- Errors made with `createError` from `nuxt/server` reach the model as
  `[status] message`. Messages of other errors are hidden in production.
- Nuxt's docs server helps with lookups: `https://nuxt.com/mcp`.

## Upload flow

1. The `create_upload_url({ albumId })` tool checks access and returns the
   format contract (below) and a URL that is valid for one hour, for that album
   only. One URL serves the whole batch, so 200 photos don't need 200 tool calls.
2. The agent sorts the files by the contract. Files that already fit are sent
   as they are. The rest go through `pcr export`, once:
   `pcr export <files> -o <empty temp dir> --max-side <maxSide> --quality <quality> --no-star --json`
3. The agent uploads each file, three at a time. With a trailing slash, curl
   appends the file name to the URL:
   `curl --fail-with-body -T IMG_1.jpg "<url>/"`
4. The server stores the file and its media record in one request and reports
   what it did with the file.
5. The agent compares the album's media count with the number of files sent.

## Format contract

`create_upload_url` returns it, so the agent never relies on numbers copied into
a skill. The values come from one shared constant that the server also uses for
validation and variants.

```json
{
  "url": "https://…/api/uploads/<token>",
  "expiresAt": "…",
  "accepts": {
    "mimeTypes": ["image/jpeg"],
    "maxBytes": 10485760,
    "storedUnchangedUpTo": { "maxSide": 4032 },
    "ifYouMustEncode": { "format": "jpeg", "quality": 92, "maxSide": 4032 },
    "keepMetadata": ["DateTimeOriginal", "GPS", "Orientation", "ICC profile"]
  },
  "serverCreates": [
    { "name": "full", "maxSide": 2000, "format": "jpeg", "quality": 85 },
    { "name": "thumb", "maxSide": 600, "format": "webp", "quality": 75 }
  ],
  "advice": "Send one file per photo, in the best quality within the limits. Don't create the smaller sizes. Don't re-encode a JPEG that already fits."
}
```

Response to each file:

```json
{
  "id": "…",
  "status": "created",
  "original": { "action": "stored-unchanged", "width": 4032, "height": 3024 },
  "dateTaken": "…",
  "hasLocation": true,
  "warnings": []
}
```

- `status` is `created` or `already-exists`.
- `original.action` is `stored-unchanged` or `re-encoded`, with a `reason`.
- `warnings` names lost data, such as a missing date. The agent can then stop
  after the first file instead of after 200.
- Errors 413 and 415 repeat `accepts` and say how to fix the file.

## Where the guidance lives

| Place                          | Content                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| Tool results and errors        | The format contract, what happened to each file, how to fix a rejected one                |
| Server `instructions`          | What the server is for, the order of tools, "send one file per photo". A few sentences    |
| Skill `upload-album` over MCP  | The full recipe: sorting files, `pcr` and `curl` commands, test file, retries, final check |

- Only the tool results are required reading. An agent without the skill must
  still be able to upload correctly, only with less convenience.
- The skill has no limits or sizes in it. It says to read them from the result of
  `create_upload_url`.
- The skill is `server/mcp/skills/upload-album/SKILL.md`, served by the toolkit.
  It is then available from any folder, not only in this repository, and is
  deployed with the server.
- Claude Code loads skills from servers added by hand since 2.1.331, but not in
  `claude -p`. It cuts `instructions` at 4,096 characters.
- Skill support in the toolkit is experimental. Fallback: the same file as a
  personal skill in `~/.claude/skills/`.

## Encoding rules

At most one lossy step for the original, and one more for each smaller size.

| File                                                | Client           | Server original  |
| --------------------------------------------------- | ---------------- | ---------------- |
| JPEG within limits, downloaded or exported before   | Send as is       | Stored unchanged |
| Camera JPEG within limits, no edits                 | `pcr` decides \* | Stored unchanged |
| HEIC, PNG, too large, or with Photo Cruiser edits   | `pcr`, once      | Stored unchanged |
| JPEG over 4032 px sent anyway, under 10 MB          | -                | Re-encoded, q92  |

\* It copies the file unless encoding makes it at least 20 % smaller.

- **Limit for the original goes from 3500 to 4032 px.** That is the size of 12 MP
  phone photos and the `pcr` default. With 3500, every such photo would be
  scaled and encoded for a 13 % shorter side. Costs more disk space.
- **The original is never encoded only to rotate it.** Browsers follow the EXIF
  orientation. Width and height in the database are the upright ones.
- **Smaller sizes are made from the uploaded file**, never from each other.
- **The client doesn't send the smaller sizes.** The server would have to check
  them against the original, uploads would grow, and `pcr` can't write WebP. It
  would save server CPU, not quality.
- **Retries cost no encoding:** the content hash is checked before sharp runs.

Details:

- Route: `server/api/uploads/[token]/[name].put.ts`, with a raw body.
- The token is an HMAC over album ID, user ID and expiry. No new table.
  Membership is checked again on each upload.
- The media ID is derived from a hash of the album ID and file content. A retry
  finds the existing record and returns it instead of creating a duplicate.
- Check that the bytes are really a JPEG; don't trust the name or header.

## Phases

### 1. Server, auth and read tools

- [x] Add the module and confirm it works with this Nuxt setup
      (`compatibilityVersion: 5`, Nitro 2) in dev and in a production build
- [x] Token auth; missing and wrong tokens give 401
- [x] `projectAccess.ts`: add checks that take a user ID; the existing helpers
      call them
- [x] Move the shared queries out of the route handlers
- [x] Tools: `list_projects`, `list_categories`, `list_albums`, `get_album`

### 2. Create and edit

- [x] Tools: `create_category`, `create_album`, `update_album` (title, year,
      month, category, sort order)
- [x] Extend the album PATCH route with the same function
- [x] Reuse the validation the web form uses, including the check that a
      category belongs to the project

### 3. Photo upload

- [ ] Extract `ingestImage()` from `upload.post.ts` and `media/index.post.ts`
- [ ] Server-side EXIF: date taken and GPS, stored in the same format as the web
      uploader
- [ ] Store a JPEG within limits byte for byte. `generateVariants` means to do
      this, but its pass-through encodes at sharp's default quality 80
      (confirmed: output is identical to an explicit quality 80). Fixing it
      also improves web uploads.
- [ ] Shared format contract; use it in validation, variants and the tool
- [ ] `create_upload_url` tool and the PUT route
- [ ] Server `instructions` and the `upload-album` skill over MCP, including what
      to do with files listed in `unreadable` or `failed`
- [ ] Lightbox download button: link to `/m/<slug>/original` for photos, with all
      EXIF including GPS. Videos keep the current link.

### 4. Later, when needed

- [ ] Video upload: stream the body to a temp file, then use the existing
      poster and transcode code. `pcr export` copies videos unchanged, so the
      100 MB limit applies to the camera file.
- [ ] `view_photos`: return thumbnails with `imageResult`, for titles and picks
- [ ] Move and delete media, with blob and job cleanup
- [ ] `get_upload_page`: link to the web uploader, for clients without a shell

Phases 1-3 leave out project creation, member invites and deletes.

Out of scope: thumbnail and full-size formats and resolutions stay as they are
(600 px WebP, 2000 px JPEG). New formats such as JPEG XL are a separate effort.

## Verification

- Unit: upload token (expired, changed, other album), EXIF parsing, media ID
- e2e: 401 without a token; no access to another user's project; the same file
  sent twice gives one record; HEIC gets a clear error with the contract; the
  stored original of a fitting JPEG has the same hash as the uploaded file
- By hand: a real folder with HEIC, JPEG, GPS and one edited photo. Compare
  date, location and orientation with the same photos uploaded on the web.

## Risks

- The toolkit is a beta. Keep tools thin over plain functions so it can be
  replaced.
- The upload URL is a secret for an hour and may appear in access logs. It only
  allows adding photos to one album.
- EXIF dates have no time zone. The web uploader reads them in the browser's
  zone, the server would use its own (probably UTC). Parse in Europe/Prague so
  both sort the same.
