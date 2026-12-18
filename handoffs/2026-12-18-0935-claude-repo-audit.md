# Repo audit: unused files and leftovers (2026-12-18)

## Asked
Full audit of the repo to find useless files and old leftovers. Audit only: nothing deleted.

## Method
Every tracked file (1368) searched by path and basename in all other tracked text files (handoffs, changelog and guide prose do not count as use). Components were also covered by `npm run check`. Checked git branches and worktrees. Limit: no function-level dead-code analysis; names built at runtime can hide a real use (assets/trello is one, and is used).

## Delete (safe, no reference anywhere)
- `trello-priority-powerup/components/priority/priority-ui-variant-mount.js`: stray nested copy (1 KB) of a 47 KB real file in `components/priority/`. Added by commit 0867b627 in the wrong folder.
- `assets/notes-180.png`, `notes-192.png`, `notes-512.png`, `notes-maskable-512.png`: no page or manifest points at them (notes.html does not use them).
- `assets/logo.svg`, `assets/logo.webp`: replaced by `logotype.svg` and `icon.*`; nothing loads them.
- `docs/img/sous-taches.png`: no guide page uses it.
- `components/shared/site-page.css`: not linked by any page (site-page.js is, the css is not).
- `completion.html`: no link, no route, no test. Progress now lives in the views.
- `landing-lab.html`: `noindex`, linked from nowhere. Delete unless still wanted as a lab page.
- `testing/gym.html` + `components/testing/*`: component playground, `noindex`, no link. Keep only if used.
- `.cursor/agent-board.md` (23 KB): claim board from 2026-12-17, stale by design; every row is done or released.
- `docs/redesign-plan.md` (Oct 13, "no browser run yet"), `docs/journey.md` (Oct 14): unreferenced, superseded by the built views.
- `setup-github-runners.bat` (25 KB): AGENTS.md section 12 says use `github-self-hosted-runner-tools`, not a per-repo copy. `scripts/setup-bluelist.ps1 -Runner` already calls the shared tool.
- `scripts/task-timer.js`: only writes `handoffs/TIMING.md`; keep only if you still use the timer.
- `setup/add-redirect-uri.cmd` + `.ps1`: one-off Trello redirect helper, only `docs/app.md` mentions it.
- `sandbox/priority-prototype.html`: README itself calls it "Prototype obsolète".

## Check before deleting
- `memory-chat.html`: tested in smoke and explore specs but no link in the UI. Link it or drop both.
- `e2e/` helpers are all used (explorer, page-checks, flows-basic run through `testDir`).
- `sandbox/e2e/_wx-gallery.html`, `sandbox/e2e/tree.html`: no reference.
- `sandbox/verify-*.js` (18): all run through `test/sandbox-verifies.test.js`, so used, but 10 are one-off checks of old features; `npm run verify` lists only 7.
- `docs/app.md`, `docs/chatgpt-api.md`, `docs/notes.md`: no inbound links, but recent. Move into `docs/guide` or link from `README`.
- `keep.html`: 287 B redirect to `notes.html` for old home-screen shortcuts. Keep.
- `scripts/demo/store.mjs`, `scripts/handoff-check.mjs`, `scripts/roadmap-build.js`, `scripts/icons.custom.json`: used by tests only. Fine.

## Git hygiene
- 49 remote branches already merged into `main`: delete (`agent/qa`, 40 `claude/*`, `cursor/mobile-layout-bdcf`, `feat/vvd-icons`, `mgmt/3fe0a243c3`, `page-titles`, `quality-pass`).
- 14 remote branches not merged (`autobots/*`, 12 `claude/*`): review each, then delete or merge.
- Worktrees `trello-priority-powerup-qa` (modified handoffs, not mine) and `management/data/work/trees/...-3fe0a243c3`: remove once their owners are done.
- `handoffs/`: 297 files, 1.3 MB. `handoffs/ux100/` (100 findings) shipped in dd25dcb1; archive into one file or delete.
- `.gitignore.tokenade-original`: untracked tool backup at the root; delete.

## Retro
Duration: short. Verified how: grep over tracked files plus manual reads. Wasted time on: basename scan flagged all of `test/` (run by glob). Faster next time: `scripts/` audit script that skips `test/`. Perfect? no. Follow-up: owner decides the delete list.
