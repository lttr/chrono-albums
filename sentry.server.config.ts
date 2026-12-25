import * as Sentry from "@sentry/nuxt"

Sentry.init({
  dsn: "https://5dd7848ee75830557bec36d912a8ea3b@o4510533326602240.ingest.de.sentry.io/4510624742244432",

  // Set only in the Dockerfile, so tests and local servers report nothing
  enabled: Boolean(process.env.SENTRY_ENVIRONMENT),

  // Performance monitoring - capture all transactions
  tracesSampleRate: 1.0,

  // Debug mode disabled
  debug: false,
})
