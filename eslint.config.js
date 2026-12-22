import customConfig from "@lttr/nuxt-config-eslint"
import importX from "eslint-plugin-import-x"
import oxlint from "eslint-plugin-oxlint"
import withNuxt from "./.nuxt/eslint.config.mjs"

// Oxlint (`vp check`) covers the scripts, ESLint the Vue files
export default withNuxt(
  { ignores: ["**/*.{js,mjs,cjs,ts,mts,cts}"] },
  customConfig,
  {
    plugins: {
      "import-x": importX,
    },
    rules: {
      "import-x/no-extraneous-dependencies": [
        "error",
        {
          // Packages provided by Nuxt/Nitro at runtime
          whitelist: ["h3", "nitropack", "vue", "vue-router", "#imports"],
        },
      ],
    },
  },
).append(oxlint.buildFromConfigFile("./vite.config.ts"))
