# About pages in the app

- **Agent:** claude (Haiku 5.5)
- **Asked:** restyle roadmap, status and news pages in the app style, under Avancé > À propos.

## Plan
- [x] About page (`about.html`, `components/about/`) with sections Nouveautés, Feuille de route, État via `?section=`
- [x] Register in Avancé (`view-tabs.js`), frame list (`view-stack.js`), skeleton
- [x] Old public pages redirect to the sections; Settings footer links updated
- [x] Roadmap keeps the app address (`writeSearch`), API path absolute for /app/
- [x] Unit tests, structure check, screenshots at 1280 and 390 px, light and dark

## Decisions
- Public pages kept as redirects (not deleted) so old links and og previews still work.

## Files touched
about.html, components/about/*, components/roadmap/*, components/shared/{view-tabs,view-stack,skeleton}.js, roadmap.html, status.html, changelog.html, settings.html, test/roadmap.test.js, test/about-page.test.js, CHANGELOG.md

## Changelog line
Avancé > À propos : Nouveautés, Feuille de route et État sont dans l'application.

## Retro
- **Duration:** about 1 h
- **Verified how:** node tests (about, roadmap, site-pages, skeleton, view-shell), check-structure, Playwright screenshots of the dev server.
- **Wasted time on:** first-run onboarding redirect hid the pages in a fresh browser profile.
- **Perfect?** no
- **Follow-up:** the ideas list needs the Worker (`/roadmap/api`) to show votes; not checked locally. Check on bluelist.io/app/about after deploy.
