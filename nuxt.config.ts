import { dirname, join } from "node:path"
import ffprobe from "@ffprobe-installer/ffprobe"

export default defineNuxtConfig({
  modules: [
    "@nuxthub/core",
    "@nuxt/eslint",
    "@nuxt/fonts",
    "@nuxt/icon",
    "@nuxt/image",
    "@nuxtjs/color-mode",
    "@nuxtjs/mcp-toolkit",
    "@nuxtjs/plausible",
    "@nuxtjs/seo",
    "@lttr/nuxt-puleo",
    "@sentry/nuxt/module",
  ],
  runtimeConfig: {
    ownerEmail: "",
    mcp: {
      token: "",
      userEmail: "",
    },
  },
  components: { dirs: [] },
  imports: { scan: false },
  css: ["~/assets/css/main.css"],
  // `nuxt db migrate` fails when Nuxt picks the directory itself
  buildDir: ".nuxt",
  routeRules: {
    "/admin/**": { appLayout: "admin" },
  },
  site: {
    url: "https://chrono-albums.lttr.cz",
    name: "Chrono Albums",
    description: "A web app for chronological photo albums",
    defaultLocale: "cs",
    indexable: false,
  },
  colorMode: {
    classPrefix: "is-",
    classSuffix: "",
  },
  sourcemap: {
    client: "hidden",
  },
  future: {
    compatibilityVersion: 5,
  },
  experimental: {
    staticRoutes: true,
    strictRouteTypes: true,
    typescriptPlugin: true,
  },
  compatibilityDate: "2026-11-19",
  nitro: {
    externals: {
      // The package finds its binary at runtime, so tracing misses it
      traceInclude: [ffprobe.path, join(dirname(ffprobe.path), "package.json")],
    },
    esbuild: { options: { target: "esnext" } },
    experimental: {
      tasks: true,
    },
    scheduledTasks: {
      // Run maintenance every minute: recover stuck jobs, cleanup old jobs
      "* * * * *": ["jobs:maintenance"],
    },
  },
  vite: {
    // The photo conversion loads its HEIC decoder only when needed
    worker: { format: "es" },
    optimizeDeps: {
      // Found only at the first HEIC otherwise, which reloads the page
      include: ["libheif-js/wasm-bundle.js"],
      // Bundling them would break the paths to their WebAssembly files
      exclude: ["@jsquash/jpeg", "@jsquash/resize"],
    },
  },
  hub: {
    db: {
      dialect: "sqlite",
      // Wait when another program has the database locked. Without this the
      // write fails and libsql keeps its lock: later writes look fine but are
      // lost. See https://github.com/tursodatabase/libsql-client-ts/issues/352
      connection: { timeout: 5000 },
    },
    blob: true,
  },
  typescript: {
    appTsConfig: { include: ["../tests/**/*"] },
    serverTsConfig: { include: ["../scripts/**/*"] },
  },
  aiReady: false,
  ogImage: {
    enabled: false,
  },
  mcp: {
    name: "Chrono Albums",
    autoImports: false,
  },
  plausible: {
    ignoredHostnames: ["localhost"],
    apiHost: "https://plausible.lttr.cz",
  },
  $development: {
    // Ad blockers block the module's files on the dev server, which stops the app.
    // `enabled: false` would still load them.
    plausible: false,
  },
  sentry: {
    org: "lukas-trumm",
    project: "chrono-albums",
  },
  skewProtection: false,
})
