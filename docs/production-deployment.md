# Production Deployment

Coolify-managed Node.js server running in Docker on VPS. The image is built from the `Dockerfile`: set **Build strategy** to **Dockerfile** in Coolify. The Node version comes from the `Dockerfile` (keep its major version in line with `.node-version`), pnpm from `packageManager`.

## Image

- The final image has only `.output`, `scripts/migrate.ts` and `curl`, which Coolify's health check needs. Copy any other file needed at runtime in the `Dockerfile`.
- `.dockerignore` keeps files the build doesn't need out of it, so changing them doesn't trigger a new Nuxt build.
- The image sets `SENTRY_ENVIRONMENT`. The server reports to Sentry only when it is set, so local runs and tests stay out.
- Dependencies are a separate layer, reinstalled only when `package.json`, the lockfile or `pnpm-workspace.yaml` changes.

## Visitor IP Address

Requests go visitor → Cloudflare → Traefik → app. better-auth limits login attempts per IP address, so it needs the visitor's address and not Cloudflare's. Three settings work together:

| Where                                       | Setting                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Coolify: Server → Proxy → Configuration     | `--entrypoints.https.forwardedHeaders.trustedIPs=<ranges>` in `command`, separated by commas |
| `layers/auth/server/utils/cloudflareIps.ts` | The same ranges, used as `trustedProxies` in better-auth                                     |
| Coolify: application → Healthcheck          | Path `/api/health`                                                                           |

- **Traefik** passes `X-Forwarded-For` on only from Cloudflare and adds Cloudflare's address. For anyone else it replaces the header, so a forged one has no effect.
- **better-auth** reads the header from the right, skips Cloudflare's addresses and takes the next one. Forged entries further left don't count.
- **The health check** has no visitor address. On `/` it would load the session and make better-auth warn that it "could not determine a client IP". On `/api/health` it doesn't, so this warning in the log means a real problem.

The ranges come from [cloudflare.com/ips](https://www.cloudflare.com/ips/). When they change, update both places. Traefik needs a restart, which briefly interrupts every app on the server.

Don't read `CF-Connecting-IP` instead. The server also accepts requests that skip Cloudflare, and those can forge it.

### Check

The path doesn't exist, but has the login limit of 3 requests in 10 seconds:

```bash
for i in 1 2 3 4 5; do
  curl -s -o /dev/null -w "%{http_code} " -X POST -H "X-Forwarded-For: 203.0.113.$i" \
    https://chrono-albums.lttr.cz/api/auth/sign-in/none
done
```

Expect `404 404 404 429 429`. While it is blocked, the same path must return 404 from another network, such as a phone on mobile data. A 429 there means that visitors share one limit.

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
