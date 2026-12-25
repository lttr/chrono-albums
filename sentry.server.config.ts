import * as Sentry from "@sentry/nuxt"

Sentry.init({
  dsn: "https://5dd7848ee75830557bec36d912a8ea3b@o4510533326602240.ingest.de.sentry.io/4510624742244432",

  // Set only in the Dockerfile, so tests and local servers report nothing
  enabled: Boolean(process.env.SENTRY_ENVIRONMENT),

  // Time one in ten requests; errors are always sent
  tracesSampleRate: 0.1,

  // No user details, and no contents of requests and responses
  dataCollection: { userInfo: false, httpBodies: [] },

  // Debug mode disabled
  debug: false,
})
