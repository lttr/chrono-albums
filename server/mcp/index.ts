import { defineMcpServer } from "@nuxtjs/mcp-toolkit/server"
import { validateMcpToken } from "~~/server/utils/mcpAuth"

export default defineMcpServer({
  instructions: `Chrono Albums keeps photo albums. Projects contain albums, and optionally categories that group them.

To add photos: find the project with list_projects, find the album with list_albums or make it with create_album, then call create_upload_url and send the files to that URL from a shell. Its result says which files are accepted. Send one file per photo; the server makes the smaller sizes. The upload-album skill has the full recipe.`,
  auth: {
    schemes: ["bearer"],
    validate: ({ token }) => validateMcpToken(token),
  },
})
