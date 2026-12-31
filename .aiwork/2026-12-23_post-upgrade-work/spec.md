---
status: in-progress
references:
  - "Upgrade: branch upgrade/2026-12-22, commits 1c9b517..dd0226b"
---

# Work after the 2026-12-22 stack upgrade

Everything the upgrade report proposed or left open. All of it lands on `main`. Sections are in the order to do them. Each says what must be true at the end, not how to get there. Tick the box when the "Done when" line holds.

Reasons for the order:

- Sections 2 to 4 come before the first deploy, so the new version goes live with the write routes closed.
- The test setup (7) comes before project permissions (8), which need tests the most.
- Sentry (9) comes before the riskier runtime changes (10 to 12), so their errors are visible.
- ESLint 10 (14) and TypeScript 7 (15) wait for something outside this repo. They don't hold up anything else.

## 1. Upgrade on main

- [x] Done

The 10 upgrade commits are on `upgrade/2026-12-22` only. Local `main` is also 2 commits ahead of `origin/main`.

The old Coolify setup (Nixpacks) can't build this version. If Coolify deploys on push, section 5's settings must be in place before `main` is pushed.

**Done when:** `main` contains the upgrade and `vp run verify` passes on it.

## 2. Login required on all write and admin routes

- [x] Done

These routes don't check who is calling, so anyone who knows the URL can write data and fill the disk:

- `POST /api/projects`
- `POST /api/categories`
- `POST /api/albums`
- `POST /api/media`
- `POST /api/upload`
- `GET /api/admin/jobs`
- `POST /api/admin/jobs/[id]/retry`

Public gallery pages, their `by-slug` routes and `/m/` stay open.

**Done when:** each of the seven returns 401 without a session and works as before with one, and a rejected upload writes no file.

## 3. Four old bugs

- [x] Done

- **Team page:** `/admin/projects/<id>/team` returns 500 when loaded directly. Composables run after an `await`, where the Nuxt context is lost.
- **Hydration mismatch:** pages with `AdminCard`, such as `/admin/projects`, log one. Cause not found yet.
- **Seeding:** `vp run db:seed` fails on the `job` table. `scripts/seed.ts` doesn't exclude it from the schema it gives to `drizzle-seed`.
- **Invalid input:** `POST /api/projects` returns 500 instead of 400. The categories, albums and media create routes catch validation errors the same way.

**Done when:** the team page loads directly, the `AdminCard` pages log no mismatch, `db:seed` succeeds on a fresh database, and all four create routes return 400 for invalid input.

## 4. Correct docs

- [x] Done

- `docs/authentication.md` names `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The app reads `NUXT_AUTH_SECRET`, `NUXT_PUBLIC_AUTH_URL`, `NUXT_AUTH_GOOGLE_CLIENT_ID` and `NUXT_AUTH_GOOGLE_CLIENT_SECRET`.
- `docs/database-workflow.md` points to `server/tasks/db-seed.ts`, which doesn't exist, and says seeding needs a running dev server. The seed is the standalone `scripts/seed.ts`.
- `docs/database-workflow.md` and `README.md` use `nr` and `pnpm run` commands. The project uses `vp run`.

**Done when:** following either doc from scratch gives a working login setup and a seeded database.

## 5. First Railpack deploy

- [ ] Done

**Status 2026-12-25:** the build has since moved from Railpack to the `Dockerfile` (c3e787d), so step 2 no longer applies. The checks on the live site are still open.

Needed in this order:

1. Back up the host `data/` directory (database and uploads).
2. In Coolify, set the build strategy to Railpack (marked Beta there) and clear the custom start command. `railpack.json` sets it.
3. Deploy `main`.

The upgrade couldn't check these, so check them on the live site: Google login, a photo upload, a video upload including transcoding, lightbox video playback and download, and how the pages look.

**Done when:** production runs `main`, existing albums are intact, and every check above passes.

## 6. Production image check in the upgrade rules

- [x] Done

Only starting the production image and running its migrations caught the crash fixed in `dd0226b`. The rules of the `stack-upgrade` skill don't ask for that check. They live outside this repo.

**Done when:** the skill's rules require building and starting the production image, with migrations, as part of an upgrade.

## 7. Tests split into unit, nuxt and e2e

- [x] Done

There is one test today, `tests/app.nuxt.spec.ts`. The model is the three test projects in `lttr/nuxt-template`.

**Done when:** each of the three groups runs on its own, has at least one real test, and is part of `vp run verify`. The e2e group covers the 401 responses from section 2.

## 8. Project permissions enforced

- [x] Done

`docs/permissions.md` describes owner and member roles, but the server enforces them only on the member routes. Today:

- Any logged-in user can list all projects, categories and albums, and change any album's sort order.
- `GET /api/albums/[id]` checks nothing, not even login.
- Any logged-in user will be able to create content in any project, even after section 2.
- `POST /api/upload` receives only a file and an ID, so it can't tell which project the file belongs to.
- Creating a project doesn't record its owner, so its creator can't invite anyone.
- Jobs belong to no role. The docs define no global admin.

**Decided:** the oldest user account becomes owner of projects without one, through migration `0006_careless_violations.sql`. Owners and members see and retry the jobs of their own projects.

**Done when:** every admin read and write follows the table in `docs/permissions.md`, creating a project makes its creator the owner, every existing project has exactly one owner, and tests cover owner, member and outsider.

## 9. Sentry 11

- [ ] Done

**Status 2026-12-25:** code is on version 11, which loads the server config itself. Only the production image reports (`SENTRY_ENVIRONMENT` in the `Dockerfile`). Decided: no user details, no contents of requests and responses, and timings for 10% of requests. Open: the test errors from production.

`@sentry/nuxt` is on 10.78. Server errors probably don't reach Sentry today, because the start command never loads the server config. Version 11 bundles it.

**To decide:** whether to keep sending personal data (`sendDefaultPii: true`) and recording every request (`tracesSampleRate: 1.0`).

**Done when:** a test error from the production server and one from the browser both appear in Sentry with readable stack traces, and both settings match the decision.

## 10. Plausible module 5

- [ ] Done

**Status 2026-12-25:** code is on version 5, which needed no config change. It is deployed together with the rest after all. Open: the check in production.

`@nuxtjs/plausible` is on 2.0. Version 5 uses a different tracking script. Deploy it separately from other changes, so a drop in the numbers has one possible cause.

**Done when:** page views from production show up in Plausible, and the numbers after a few days are in line with those before.

## 11. fluent-ffmpeg replaced

- [ ] Done

**Status 2026-12-25:** replaced by `server/utils/ffmpeg.ts`, with tests on a generated video. Open: the check in production.

The package is deprecated. It is used in `server/utils/video-variants.ts` (metadata and poster frame) and `server/utils/video-transcoder.ts` (transcoding to MP4). No test covers either.

**Done when:** `fluent-ffmpeg` and its types are gone, a test with a real video covers metadata, poster and transcoding, and a video uploaded to production plays.

## 12. better-auth 1.7

- [ ] Done

**Status 2026-12-25:** code is on 1.7. The `issuer` column was only in 1.7.0 to 1.7.2, so there is no migration. Open: the backup and the Google login in production.

The project is held on 1.6. Version 1.7 needs a new `account.issuer` column, filled in for existing accounts. A mistake locks people out, and only a real Google login can prove it works. Back up the production database right before the deploy.

**Done when:** in production, an existing user logs in with Google and keeps their account and projects, and a new user can sign up.

## 13. Scheduled upkeep routine

- [ ] Done

**Status 2026-12-31:** the prompt is `.claude/routines/deps-update.md`. Not scheduled yet, no run yet.

The model is the weekly routine in `lttr/nuxt-template`, `.claude/routines/template-update.md`. It updates dependencies, looks for new best practices and opens at most one PR.

**Decided 2026-12-31:**

- It runs weekly, on Monday morning.
- It only updates dependencies. Safe updates get a PR that it merges itself after a code review and a security check. That deploys them, and it smoke-tests the live site. The rest goes into one PR for review.
- New versions must be at least 3 days old (`minimumReleaseAge`).

**Done when:** the routine's prompt is in this repo, it is scheduled, and one run has finished with a usable result.

## 14. ESLint 10

- [x] Done

**Status 2026-12-25:** done with `@lttr/nuxt-config-eslint` 0.5.0. No rule was lost, three for scoped styles are new.

**Waits for:** a release of `@lttr/nuxt-config-eslint` that supports ESLint 10. The latest, 0.4.2, allows only version 9.

**Done when:** that release is out, this project uses it with ESLint 10, and `vp run lint:vue` passes with no rules lost.

## 15. TypeScript 7

- [ ] Done

**Status 2026-12-25:** `typescript-eslint` 8.77 supports TypeScript only below 6.1. That is also what `lttr/nuxt-template` waits for.

**Waits for:** `lttr/nuxt-template` moving to TypeScript 7. It stays on 6 for now, and so does this project.

**Done when:** the project is on TypeScript 7 and `vp run verify` and the production build pass.
