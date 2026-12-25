import { useRuntimeConfig } from "nuxt/server"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { db } from "hub:db"
import * as authSchema from "../db/schema"
import { CLOUDFLARE_IPS } from "./cloudflareIps"

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: authSchema,
  }),
  socialProviders: {
    google: {
      clientId: useRuntimeConfig().auth.google.clientId,
      clientSecret: useRuntimeConfig().auth.google.clientSecret,
    },
  },
  secret: useRuntimeConfig().auth.secret,
  baseURL: useRuntimeConfig().public.authUrl,
  trustedOrigins: [useRuntimeConfig().public.authUrl].filter(Boolean),
  advanced: {
    // Production gets "visitor, Cloudflare" in X-Forwarded-For. Skip Cloudflare,
    // so the login limit counts each visitor.
    ipAddress: { trustedProxies: CLOUDFLARE_IPS },
  },
})

export type Auth = typeof auth
