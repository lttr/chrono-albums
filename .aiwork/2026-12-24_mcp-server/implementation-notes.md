# Implementation notes

- **Not live yet:** `NUXT_MCP_TOKEN` and `NUXT_MCP_USER_EMAIL` are set in Coolify
  (runtime only), but phase 1 is only on the branch `feat/mcp-server`. After the
  deploy, check that `/mcp` gives 401 without the token and works with it. The
  configured user must have signed in to the app once.
- **Don't run `typecheck` and the e2e tests at the same time.** Both write the
  generated files in `node_modules/@nuxthub/db`, and e2e then fails with 401s.
- **`get_album` differs from the web API.** It returns the album with its media
  count, and the list of media only with `includeMedia: true`, without inline
  previews and URLs. A full list of a big album would flood the agent's context.
- **No `@modelcontextprotocol/*` packages are needed.** Only the toolkit's
  optional `sdk` engine and its test helpers use them.
- **The web uploader refuses `.HEIC` files in Chromium on Linux.** The browser
  gives them no MIME type, so they are treated as videos. This is older than
  this branch and not fixed here. Because of it, HEIC uploads were compared with
  the source files and not with the web uploader; dates, positions and
  orientation match. JPEGs match the web uploader too.
- **The HEIC files sampled in `~/Photos` have no GPS.** Position was tested on a
  copy with GPS added by `exiftool`.
- **The skill over MCP was read only with a plain `resources/read`.** Check in
  Claude Code that `upload-album` shows up as a skill after connecting to `/mcp`.
- **Two exports of one photo make two photos.** The media ID comes from the bytes,
  and there is no delete tool yet. The skill warns about it.
