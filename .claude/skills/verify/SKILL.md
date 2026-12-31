---
name: verify
description: Confirm a change works by using the running app. Use after a behaviour or UI change, before reporting it done.
---

If no app code changed since the last run in this session, don't repeat it: point to that result.

Start the app with the `run-app` skill and use the change as a user would, in a headless browser for anything visible. Look at the screenshots, also at mobile width.

- **Roles**: the mock user is always the site owner, but in a freshly seeded database only a member of the third project ("Rodinné fotky"). That is enough to check a project member in the dev server.
- **Someone who isn't the site owner** needs a production build with mock login off. Copy `.output` and the database to a temporary folder and replace the absolute path of `.data` in the copied server files. Add a user, a session and a membership (a project can have only one owner). Take the variables from `setup()` and the cookie from `cookieOf` in `tests/e2e/auth.test.ts`.
- **Hydration bugs** show up only in the production build.
- **Never run e2e tests next to a typecheck, build or dev server.** They share a generated file with the database path, so the tests can end up in `.data`.

Report **Checked** (what you did and saw) and **Not checked** (what you left out and why).
