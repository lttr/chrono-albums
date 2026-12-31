---
name: deps-update
description: Weekly dependency update. Merges safe updates, checks the deployed site, and leaves the rest in a PR for review.
---

# Dependency update

Follow `/maintenance:dependency-update`. What differs here:

- **Safe updates get their own PR, which you merge.** If the merge is blocked, leave the PR open for me and don't look for another way. Safe means a patch or minor that needs no code change, passes `vp run verify`, and whose production build migrates and starts with only the files the `Dockerfile` ships.
- **Review before you merge.** Run `/code-review` on the diff and check the updates for supply-chain risk: vulnerabilities it adds (`pnpm audit` before and after, since `main` already has some), new install scripts, unexpected new packages or publishers. Any finding moves that update to the PR for review; don't fix it and merge.
- **Merging to `main` deploys to production.** Wait until the new version is live (the `id` in `https://chrono-albums.lttr.cz/_nuxt/builds/latest.json` changes), then smoke-test the site with read-only requests. If the deploy or the test fails, open a revert PR, leave it unmerged and stop. If you can't reach the site, don't merge at all.
- **Everything else goes into one PR for review**, separate from the safe updates. While it is open, keep merging safe updates but don't open another.
- **Vite+ is in scope**, although its catalog rows are exact pins. They move together, to the versions the new `vite-plus` uses.
- **TypeScript stays on 6** until `typescript-eslint` supports 7.
- **No run note.** Finish with a push notification: is production healthy, what was merged, what waits for me.
