import { defineVitestProject } from "@nuxt/test-utils/config"

// Kept out of vite.config.ts so `vp check` doesn't boot Nuxt on every run
export default defineVitestProject({
  test: {
    name: "nuxt",
    include: ["**/*.test.ts"],
    environment: "nuxt",
  },
})
