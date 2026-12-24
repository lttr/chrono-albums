# Database Workflow

## Local dev workflow

```bash
# First time / fresh start
vp run db:migrate           # Apply migrations (creates .data/db/sqlite.db)
vp run db:seed              # Populate test data

# Schema changes
# 1. Edit server/db/schema/*.ts or layers/auth/server/db/schema/*.ts
vp run db:generate          # Creates new migration file
vp run db:migrate           # Applies it

# Full reset (wipe + reseed)
vp run db:reset             # Resets and seeds in one command
```

## Files involved

- `server/db/schema/` - App schema (project, category, album, media, job)
- `layers/auth/server/db/schema/` - Auth schema (user, session, account, verification)
- `server/db/migrations/` - Generated migrations (commit these)
- `.data/db/sqlite.db` - Local DB (gitignored)
- `scripts/seed.ts` - Seed logic, a standalone script (no running server needed)
- `fixtures/images/` - Photos the seed puts in the first album

## Deploy (self-hosted)

**Start command (`Dockerfile`):**

```bash
node scripts/migrate.ts && node .output/server/index.mjs
```

The production image has no `node_modules`, so `scripts/migrate.ts` applies the migrations with Node's built-in SQLite. It uses the same `_hub_migrations` table as `nuxt db migrate`.

## Key points

- Always commit migrations
- The seed deletes all existing data first, including users. Use it only for dev/test data
- Production: migrations only
