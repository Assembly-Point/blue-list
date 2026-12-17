# About: right-click menu and sub-page highlight

## Asked
Fix the broken right-click menu on À propos; sub-sub pages highlighted and with their own URL.

## Plan
- [x] Load context-menu.css on the 7 pages missing it
- [x] About marks its open section and writes ?section=
- [x] Test, browser check

## Files touched
7 root html pages, components/about/about-page.js, test/page-context-menu.test.js, CHANGELOG.md

## Changelog line
In CHANGELOG.md under 2026-12-17.

## Retro
- Verified how: node tests, npm run check, browser right-click on about.html?section=roadmap.
- Perfect? yes
