# Production Deployment

Coolify-managed Node.js server running in Docker on VPS. The image is built from the `Dockerfile`: set **Build strategy** to **Dockerfile** in Coolify. The Node version comes from the `Dockerfile` (keep its major version in line with `.node-version`), pnpm from `packageManager`.

## Image

- The final image has only `.output`, `scripts/migrate.ts` and `curl`, which Coolify's health check needs. Copy any other file needed at runtime in the `Dockerfile`.
- `.dockerignore` keeps files the build doesn't need out of it, so changing them doesn't trigger a new Nuxt build.
- The image sets `SENTRY_ENVIRONMENT`. The server reports to Sentry only when it is set, so local runs and tests stay out.
- Dependencies are a separate layer, reinstalled only when `package.json`, the lockfile or `pnpm-workspace.yaml` changes.

## Storage Architecture

### Host (VPS)

```
/data/coolify/applications/<app-id>/
├── docker-compose.yaml
├── README.md
└── data/                    ← persistent storage
    ├── db/sqlite.db         ← SQLite database
    ├── blob/                ← uploaded media
    └── temp/
```

### Container (Docker)

```
/app/                        ← Nuxt app root
├── .output/                 ← built app
└── .data/                   ← mounted from host
    ├── db/sqlite.db
    ├── blob/
    └── temp/
```

## Coolify Directory Mount

|                        | Path                                       |
| ---------------------- | ------------------------------------------ |
| **Source** (host)      | `/data/coolify/applications/<app-id>/data` |
| **Target** (container) | `/app/.data`                               |

## Setup

1. Create data directory on host:

   ```bash
   mkdir -p /data/coolify/applications/<app-id>/data
   ```

2. In Coolify: Service → Storages → Add → Directory Mount
   - Source: `/data/coolify/applications/<app-id>/data`
   - Target: `/app/.data`

3. Leave the start command in Coolify empty, the `Dockerfile` sets it (migrations, then the server)

4. Redeploy

## Result

- App writes to `/app/.data` inside container
- Data persists at `/data/coolify/applications/<app-id>/data` on host
- Survives redeployments

## Backup

Coolify doesn't backup volumes automatically. Options:

- `rsync` the host data directory to remote storage
- Cron job with `tar` + S3 upload
- Duplicati container
