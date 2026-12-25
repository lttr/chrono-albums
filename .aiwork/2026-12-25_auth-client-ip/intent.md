---
status: draft
---

# better-auth can't determine the client IP

Since the upgrade to better-auth 1.7 (6aec348, live since 2026-12-25), the
production log has this warning after the start:

> Rate limiting could not determine a client IP and is falling back to a single
> shared per-path bucket. Ensure your runtime forwards a trusted client IP
> header, then set `advanced.ipAddress.ipAddressHeaders` or
> `advanced.ipAddress.trustedProxies` so the address can be resolved.

All visitors may then share one login rate limit, so many attempts by one person
could briefly block the others. There are no users yet, but this should be fixed
before people are invited.

## Known

- Production runs behind Traefik, managed by Coolify. Other proxies in front of
  it haven't been checked.
- The warning also appears in the production image run locally without a proxy.
- The auth config is `layers/auth/server/utils/auth.ts`. It sets no
  `advanced.ipAddress`.
- `layers/auth/server/api/auth/[...all].ts` passes `event.req` to better-auth.
- `coolify app logs k8wk408k8c0o44kg0kk084c8` shows the production log.

## Possible causes, neither confirmed

- The proxy header doesn't arrive, or better-auth 1.7 doesn't trust it.
- It comes only from the server's own request for `/api/auth/get-session` during
  page rendering (`layers/auth/app/composables/useAuth.ts`), which may lack the
  header. Real login requests would then be fine.

## Done when

The cause is known, login attempts are limited per visitor in production, and a
visitor can't get around the limit by sending a forged IP header.
