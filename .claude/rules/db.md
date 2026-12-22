---
paths:
  - "server/db/**"
  - "layers/auth/server/db/**"
---

# Database (SQLite + Drizzle via NuxtHub)

- Change the schema in `server/db/schema/` or `layers/auth/server/db/schema/`, then `vp run db:generate` and `vp run db:migrate`. Commit the generated migration; never edit applied migrations by hand.
- Get the client with `import { db, schema } from "hub:db"`; don't create a second client.
- Building the app applies pending migrations to the database in `.data/`.
- Production runs migrations at start, before the server.
