# Implementation notes

- **Live in production, checked 2026-12-29:** `/mcp` gives 401 without the token
  and works with it (`list_projects` called from Claude Code). Not deployed yet:
  `7ef0d86`, the tools to update projects and categories.
- **Claude Code connects through `.mcp.json` (project scope).** The file names
  only the variable `CHRONO_ALBUMS_MCP_TOKEN`; its value is in the gitignored
  `.claude/settings.local.json`, under `env`. `claude mcp list` warns that the
  variable is missing, but sessions do read it.
- **Closed 2026-12-29 without a production upload test.** Not tried there: an
  upload, the same files sent twice, and the plan's manual comparison with web
  uploads (HEIC, GPS, an edited photo). Start here if an upload misbehaves.
- **Don't run `typecheck` and the e2e tests at the same time.** Both write the
  generated files in `node_modules/@nuxthub/db`, and e2e then fails with 401s.
- **`get_album` differs from the web API.** It returns the album with its media
  count, and the list of media only with `includeMedia: true`, without inline
  previews and URLs. A full list of a big album would flood the agent's context.
- **No `@modelcontextprotocol/*` packages are needed.** Only the toolkit's
  optional `sdk` engine and its test helpers use them.
- **The HEIC files sampled in `~/Photos` have no GPS.** Position was tested on a
  copy with GPS added by `exiftool`.
- **The skill over MCP works in Claude Code.** After connecting, it shows up as
  `chrono-albums:upload-album`.
- **Two exports of one photo make two photos.** The media ID comes from the bytes.
  The skill warns about it; `delete_media` removes the extra one.
