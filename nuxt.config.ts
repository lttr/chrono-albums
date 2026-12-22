export default defineNuxtConfig({
  modules: [
    "@nuxthub/core",
    "@nuxt/eslint",
    "@nuxt/fonts",
    "@nuxt/icon",
    "@nuxt/image",
    "@nuxtjs/color-mode",
    "@nuxtjs/plausible",
    "@nuxtjs/seo",
    "@lttr/nuxt-puleo",
    "@sentry/nuxt/module",
  ],
  components: { dirs: [] },
  imports: { scan: false },
  css: ["~/assets/css/main.css"],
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
    esbuild: { options: { target: "esnext" } },
    experimental: {
      tasks: true,
    },
    scheduledTasks: {
      // Run maintenance every minute: recover stuck jobs, cleanup old jobs
      "* * * * *": ["jobs:maintenance"],
    },
  },
  hub: {
    db: "sqlite",
    blob: true,
  },
  typescript: {
    appTsConfig: { include: ["../tests/**/*"] },
    serverTsConfig: { include: ["../scripts/**/*"] },
  },
  aiReady: false,
  eslint: {
    config: {
      nuxt: {
        sortConfigKeys: true,
      },
    },
  },
  ogImage: {
    enabled: false,
  },
  plausible: {
    ignoredHostnames: ["localhost"],
    apiHost: "https://plausible.lttr.cz",
  },
  sentry: {
    org: "lukas-trumm",
    project: "chrono-albums",
  },
  skewProtection: false,
})
