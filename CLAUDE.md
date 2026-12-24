# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
vp run dev          # Start dev server on http://localhost:3000
vp run build        # Production build
vp run verify       # Full gate: format, lint, types, Vue lint, tests
vp check --fix      # Format, lint and type-check scripts, with autofix
vp run lint:vue     # ESLint for Vue templates, which vp check doesn't read

# Database (SQLite via Drizzle)
vp run db:generate  # Generate migrations from schema changes
vp run db:migrate   # Apply migrations
vp run db:seed      # Seed with test data
vp run db:reset     # Reset database
vp run db:studio    # Open Drizzle Studio

# Testing
vp test             # Run vitest
vp test run --project unit  # One group: unit, nuxt or e2e
```

Tests live in `tests/unit` (plain functions), `tests/nuxt` (components in the Nuxt runtime) and `tests/e2e` (the built app, with its own temporary database).

Git hooks run `vp check --fix` on staged files before a commit, and Vue lint, typecheck and tests before a push.

## Architecture

**Nuxt 4 app** (`compatibilityVersion: 5`) with SQLite database via Drizzle ORM.

### Data Model

```
Project → has many → Category
       → has many → Album → has many → Media
```

- **Project**: Top-level container for organizing albums
- **Category**: Groups albums within a project (e.g., "Tábory", "Akce oddílu")
- **Album**: Photo album with year/month metadata
- **Media**: Images/videos with EXIF data (dimensions, GPS, date taken)

### Key Directories

- `app/` - Nuxt frontend (pages, components, layouts)
- `server/api/` - API routes (Nitro handlers)
- `server/db/schema/` - Drizzle schema definitions with Zod validation via `drizzle-zod`
- `shared/types/` - Shared TypeScript types and Zod schemas for validation
- `.data/blob/` - NuxtHub blob storage for uploaded media

### Database Access

```ts
import { db, schema } from "hub:db"

db.select().from(schema.album)
```

**Local DB queries**: Use `sqlite3 .data/db/sqlite.db` for direct database operations.

### Imports

- Project components, composables and utils are imported explicitly; only Nuxt and Vue built-ins are auto-imported.
- Server code imports its helpers from `nuxt/server`. Handlers that need `h3` helpers `nuxt/server` lacks (multipart, `blob.serve`) import everything from `h3`. Tasks and plugins use `nitropack/runtime`.

### Validation

Schema uses `zod` v4 for validation. Types exported from `shared/types/` include both Zod schemas and inferred TypeScript types.

## Git Commits

Use conventional commits with scope: `<type>(<scope>): <description>`

Derive scope from the area of change (e.g., `upload`, `album`, `api`, `db`, `ui`).

## Stack Notes

- **Styling**: `@lttr/puleo` CSS framework
- **Typed routes**: typed pages and strict API route types; name the response type (`useFetch<T>`) when a dynamic path matches several routes
- **Image handling**: a worker in the browser converts HEIC via `libheif-js` and shrinks big JPEGs via `@jsquash/*`, the server does it when the browser fails and makes the smaller sizes via `sharp`, EXIF via `exifreader`

## Production Deployment

Coolify-managed Node.js server in Docker on VPS (not Cloudflare Workers).

- **Host storage**: `/data/coolify/applications/<app-id>/data/`
- **Container mount**: `/app/.data` (db, blob, temp)
- **Reverse proxy**: Traefik (managed by Coolify)

See `docs/production-deployment.md` for details.
