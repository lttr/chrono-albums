import { defineMcpServer } from "@nuxtjs/mcp-toolkit/server"
import { validateMcpToken } from "~~/server/utils/mcpAuth"

export default defineMcpServer({
  auth: {
    schemes: ["bearer"],
    validate: ({ token }) => validateMcpToken(token),
  },
})
