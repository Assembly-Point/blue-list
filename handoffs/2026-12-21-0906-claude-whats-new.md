# Nouveautés dans Avancé

## Asked
Add the "What's new" (changelog) page to the Avancé group of the left side panel.

## Plan
- [x] New page whats-new.html (same shell as À propos), pinned to the changelog section
- [x] View entry under Avancé, skeleton entry, AboutPage.mount option (no URL rewrite when pinned)
- [x] npm run check, npm run test:unit (2560 pass, 0 fail)
- [x] Browser check at 1280 and 390 px (Playwright, tmp/whats-new-desktop.png)
- [x] Changelog line, commit, push main

## Decisions
- A separate page, not a query on about.html: the tests require one page per tab and one mount key per page.
- À propos keeps its Nouveautés section under Paramètres.

## Files touched
whats-new.html, components/about/about-page.js, components/shared/skeleton.js, components/shared/view-tabs.js, CHANGELOG.md (index only)

## Changelog line
Avancé : nouvelle entrée Nouveautés dans le panneau de gauche, qui ouvre le journal des nouveautés.

## Retro
Duration: one session. Verified how: unit tests, Playwright screenshot. Perfect? yes.
