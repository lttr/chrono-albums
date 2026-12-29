import { defineMcpServer } from "@nuxtjs/mcp-toolkit/server"
import { validateMcpToken } from "~~/server/utils/mcpAuth"

export default defineMcpServer({
  instructions: `Chrono Albums keeps photo albums. Projects contain albums, and optionally categories that group them.

To add photos and videos: find the project with list_projects, find the album with list_albums or make it with create_album, then call create_upload_url and send the files to that URL from a shell. Its result says which files are accepted. Send one file per photo; the server makes the smaller sizes. The upload-album skill has the full recipe. Without a shell, give the user the link from get_upload_page instead.

To add descriptions, people, places and dates to photos that are already in an album, use import_metadata for a few photos. For a whole album send a file to the metadataUrl from create_upload_url; the import-metadata skill has the format and the recipe. Visitors can see the imported data except the tags, search it, and open a page with all photos of a person.

To pick or describe photos, look at them with view_photos. move_media and delete_media change an album; deleting is final, so ask the user first.`,
  auth: {
    schemes: ["bearer"],
    validate: ({ token }) => validateMcpToken(token),
  },
})
