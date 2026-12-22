import { defineEventHandler } from "nuxt/server"
import { auth } from "../../utils/auth"

export default defineEventHandler((event) => {
  return auth.handler(event.req)
})
