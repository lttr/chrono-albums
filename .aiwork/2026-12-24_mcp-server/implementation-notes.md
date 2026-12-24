# Implementation notes

- **Before the MCP server works in production:** set `NUXT_MCP_TOKEN` (e.g. from
  `openssl rand -base64 32`) and `NUXT_MCP_USER_EMAIL` in Coolify. Until then
  `/mcp` answers 401 to everything. That user must have signed in once.
- **`get_album` differs from the web API.** It returns the album with its media
  count, and the list of media only with `includeMedia: true`, without inline
  previews and URLs. A full list of a big album would flood the agent's context.
- **No `@modelcontextprotocol/*` packages are needed.** Only the toolkit's
  optional `sdk` engine and its test helpers use them.
