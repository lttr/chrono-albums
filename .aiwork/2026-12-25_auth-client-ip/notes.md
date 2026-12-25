# Client IP behind Cloudflare: cause and fix

## Cause

Two separate problems:

1. **The warning was harmless.** Coolify's health check ran `curl http://localhost:3000/` inside the container. Rendering `/` asks for `/api/auth/get-session`, and that request had no `X-Forwarded-For`. better-auth logs the warning once per process, so it said nothing about later requests.
2. **The login limit didn't work, without any warning.** Requests go visitor → Cloudflare → Traefik → app. Traefik didn't trust Cloudflare and replaced `X-Forwarded-For` with Cloudflare's address. better-auth trusts a header with a single address, so it counted Cloudflare's addresses instead of visitors.

Production before the fix, with a limit of 3 requests in 10 seconds:

| Route                                    | Result                                    |
| ---------------------------------------- | ----------------------------------------- |
| Directly to the server, forged header    | Blocked after 3                           |
| Through Cloudflare, new connections      | 16 of 16 allowed, so the limit was evaded |
| Through Cloudflare, one connection       | Blocked after 3                           |

## Fix

- **App:** `advanced.ipAddress.trustedProxies` in `layers/auth/server/utils/auth.ts` lists Cloudflare's ranges, kept in `cloudflareIps.ts` next to it. better-auth reads the header from the right and skips them.
- **Traefik:** `forwardedHeaders.trustedIPs` on the `https` entrypoint has the same ranges. Applied on 2026-12-25 with a proxy restart. It affects all apps on the VPS.
- **Coolify:** the health check path is `/api/health` instead of `/`. Changed on 2026-12-25.

## Decisions

- **Not `ipAddressHeaders: ["cf-connecting-ip"]`:** the server also answers requests that skip Cloudflare, and those could forge this header.
- **Not closed:** someone could send traffic to the server through their own Cloudflare account. That needs a Cloudflare Tunnel or Authenticated Origin Pulls with an own certificate.

## Verified

- An e2e test covers the limit per visitor, changing Cloudflare addresses and forged entries.
- The production image behind Traefik 3.7.16 with the same setting, run locally: one visitor was blocked after 3 requests despite forged headers, five visitors weren't blocked, and direct requests with forged headers were blocked after 3.
- Production after the deploy of f12bcb1 on 2026-12-25: through Cloudflare, new connections with forged headers were blocked after 3 requests. A direct request from the same visitor was then blocked too, so both routes count the visitor's own address. The warning is gone from the log.
