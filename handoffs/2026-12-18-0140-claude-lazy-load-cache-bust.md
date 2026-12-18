# Cache busting for files loaded by side-nav

- **Agent:** claude
- **Asked at:** 2026-12-18 01:40 (local)
- **Finished at:** 2026-12-18 01:55

## Asked
"Add cache busting": the focus bar did not show after a deploy.

## Plan
- [x] find what is not versioned: pages already get ?v=<commit> (version-assets.js) and content-named chunks; only the files side-nav.js loads by itself (focus-bar, panel-resize) had no version and were cached 1 h
- [x] stamp them with the page's build (PriorityBrand.withBuild, now exported); add brand.js to calendar and journey, which load side-nav without it
- [x] test, changelog line
- [x] check, unit tests, browser: requests carry ?v= when the page has the build meta; committed; on `main`

## Decisions
- Reuse brand.js withBuild (reads meta cerveau-build) instead of a second copy in side-nav.

## Files touched
- `components/shared/brand.js`, `components/shared/side-nav.js`, `calendar.html`, `journey.html`, `test/brand.test.js`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
- Mises à jour : la barre de progression et les poignées des panneaux arrivent dès le déploiement, sans attendre une heure ni forcer le rechargement.

## Retro
- **Duration:** 15 min.
- **Verified how:** unit test for withBuild; Playwright on table, calendar, journey with a build meta: the 5 lazy files load with ?v=.
- **Wasted time on:** nothing.
- **Faster next time:** any new lazy `./components/...` load goes through `built()` in side-nav.js.
- **Perfect?** no: /app pages (behind sign-in) not checked live for the build meta; demo pages have it.
- **Follow-up:** none.
