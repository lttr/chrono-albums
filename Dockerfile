FROM node:26-trixie-slim AS build
WORKDIR /app
ENV CI=true NUXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"
# The project's own install scripts prepare a dev checkout, the build doesn't need them
RUN --mount=type=cache,id=chrono-albums-pnpm,target=/pnpm-store \
  npm pkg delete scripts.postinstall scripts.prepare \
  && pnpm install --frozen-lockfile --prefer-offline --store-dir /pnpm-store

COPY . .
RUN node_modules/.bin/nuxt build

FROM node:26-trixie-slim
WORKDIR /app
ENV NODE_ENV=production SENTRY_ENVIRONMENT=production
# Coolify's health check runs curl inside the container
RUN apt-get update \
  && apt-get install --yes --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

COPY scripts/migrate.ts ./scripts/
COPY --from=build /app/.output ./.output

EXPOSE 3000
CMD ["sh", "-c", "node scripts/migrate.ts && exec node .output/server/index.mjs"]
