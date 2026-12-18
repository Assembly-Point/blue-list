# Load errors on bluelist.io/app

## Asked
"ensure no errors" with console logs: panel-resize TypeError, TableUI/ViewTabs not defined, 404 on components/b chunks.

## Plan
- [x] Root causes
- [x] Fix and test
- [x] Smoke every built page and seeded demo, desktop and phone
- [x] Push

## Decisions
- panel-resize had no chevron for `edge: 'right'`: extracted pure `chevron()`.
- A deploy deletes old chunks: bundled pages now stop and reload once (inline guard from bundle-site.js).
- Demo chip no longer throws when an unseeded demo redirects.

## Files touched
components/shared/panel-resize.js, scripts/bundle-site.js, scripts/demo/backend.mjs, test/{bundle-site,panel-resize}.test.js, CHANGELOG.md

## Changelog line
In CHANGELOG.md under 2026-12-17.

## Retro
- Duration: ~15 min
- Verified how: check, unit tests (2368 pass), Chrome load of dist and seeded demo.
- Wasted time on: CRLF in a patch script.
- Faster next time: use Edit on CRLF files.
- Perfect? yes
- Follow-up: none
